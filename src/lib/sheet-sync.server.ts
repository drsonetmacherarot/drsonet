import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  ARCHIVE_AFTER_DAYS,
  ARCHIVE_HEADERS,
  ARCHIVE_TITLE,
  SHEET_TABLES,
  type Lookups,
  type Row,
  sameToken,
  sheetRow,
} from "./sheet-sync";
import { buildReports, type ReportData } from "./sheet-reports";
import { dhakaDate } from "./chalan-schema";

type Admin = SupabaseClient<Database>;
type Body = {
  cursors?: Record<string, number>;
  deletedCursor?: number;
  archiveAck?: string[];
  limit?: number;
  /** Ask for the page tabs (আয় ব্যয়, ম্যানাজার, দাগ …) instead of the row changes. */
  reports?: boolean;
};
// The sync functions are newer than the generated types.
type Rpc = (
  fn: string,
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message: string } | null }>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

const archiveCutoff = () => new Date(Date.now() - ARCHIVE_AFTER_DAYS * 86400000).toISOString();

/** POST /api/sheet-sync — called only by the owner's Google Sheet script with SHEET_SYNC_TOKEN. */
export async function handleSheetSync(
  request: Request,
  admin?: Admin,
  token = process.env["SHEET_SYNC_TOKEN"] ?? "",
) {
  if (!token) return json({ error: "SHEET_SYNC_TOKEN সেট করা নেই" }, 503);
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!sameToken(given, token)) return json({ error: "ভুল টোকেন" }, 401);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: "ভুল অনুরোধ" }, 400);
  }
  const db = admin ?? (await import("@/integrations/supabase/client.server")).supabaseAdmin;
  const rpc = db.rpc.bind(db) as unknown as Rpc;
  if (body.reports) {
    try {
      return json({ reports: buildReports(await loadReportData(db, rpc)) });
    } catch {
      return json({ error: "হিসাবের ট্যাব বানানো যায়নি" }, 500);
    }
  }
  const limit = Math.min(Math.max(Number(body.limit) || 1000, 1), 5000);

  // 1. কার্যক্রম lines the sheet has saved can leave the database (only the old ones).
  const ack = (body.archiveAck ?? []).filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 5000);
  let archived = 0;
  for (let i = 0; i < ack.length; i += 200) {
    const { data, error } = await db
      .from("activity_log")
      .delete()
      .in("id", ack.slice(i, i + 200))
      .lt("created_at", archiveCutoff())
      .select("id");
    if (error) return json({ error: "আর্কাইভ মুছে ফেলা যায়নি" }, 500);
    archived += data?.length ?? 0;
  }

  // 2. Changed rows per table.
  const [buyers, staff] = await Promise.all([
    db.from("buyers").select("id,name"),
    db.from("salary_staff").select("slot,name"),
  ]);
  const lookups: Lookups = {
    buyers: new Map((buyers.data ?? []).map((b) => [b.id, b.name])),
    staff: new Map((staff.data ?? []).map((s) => [s.slot, s.name])),
  };
  const tables = [];
  for (const def of SHEET_TABLES) {
    const after = Number(body.cursors?.[def.table]) || 0;
    const { data, error } = await rpc("sheet_changes", {
      _table: def.table,
      _after: after,
      _limit: limit,
    });
    if (error) return json({ error: `${def.title}: তথ্য পাওয়া যায়নি` }, 500);
    const rows = (data as Array<{ seq: number; row_data: Row }>) ?? [];
    tables.push({
      table: def.table,
      title: def.title,
      headers: ["ID", ...def.columns.map(([h]) => h)],
      rows: rows.map((r) => sheetRow(def, r.row_data, lookups)),
      cursor: rows.length ? Number(rows[rows.length - 1]!.seq) : after,
      more: rows.length === limit,
    });
  }

  // 3. Deleted rows.
  const deletedAfter = Number(body.deletedCursor) || 0;
  const deleted = await rpc("sheet_deleted", { _after: deletedAfter, _limit: limit });
  if (deleted.error) return json({ error: "মুছে ফেলা সারি পাওয়া যায়নি" }, 500);
  const gone = (deleted.data as Array<{ seq: number; table_name: string; row_key: string }>) ?? [];

  // 4. কার্যক্রম older than the cutoff, for the archive tab.
  const old = await db
    .from("activity_log")
    .select("id,created_at,action,details,profiles(name)")
    .lt("created_at", archiveCutoff())
    .order("created_at")
    .limit(Math.min(limit, 1000));
  if (old.error) return json({ error: "কার্যক্রম পাওয়া যায়নি" }, 500);

  return json({
    tables,
    deleted: {
      rows: gone.map((d) => ({ table: d.table_name, key: d.row_key })),
      cursor: gone.length ? Number(gone[gone.length - 1]!.seq) : deletedAfter,
      more: gone.length === limit,
    },
    archive: {
      title: ARCHIVE_TITLE,
      headers: ["ID", ...ARCHIVE_HEADERS],
      rows: (old.data ?? []).map((a) => [
        a.id,
        new Date(a.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }),
        a.profiles?.name ?? "",
        a.action,
        a.details ?? "",
      ]),
      more: (old.data?.length ?? 0) === Math.min(limit, 1000),
    },
    archived,
  });
}

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
/** Every row of a query, 1000 at a time (PostgREST's page size). */
async function all<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error || !data) throw new Error(error?.message ?? "no data");
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/** Everything the page tabs are built from (whole history; the database is small). */
async function loadReportData(db: Admin, rpc: Rpc): Promise<ReportData> {
  const today = dhakaDate();
  const [
    chalans,
    dailyExpenses,
    advanceEntries,
    dayEntries,
    cashAdditions,
    payments,
    salary,
    buyers,
    nonrefundable,
    dag,
    ledger,
  ] = await Promise.all([
    all((a, b) =>
      db
        .from("chalans")
        .select(
          "id,number,date,supplier_name,address,phone,weight,gross,net,commission,tax,labor,association,expenses,extra",
        )
        .eq("deleted", false)
        .order("id")
        .range(a, b),
    ),
    all((a, b) => db.from("daily_expenses").select("date,field,amount").order("id").range(a, b)),
    all((a, b) =>
      db
        .from("advance_entries")
        .select("date,supplier,field,amount,party")
        .order("updated_at")
        .order("id")
        .range(a, b),
    ),
    all((a, b) =>
      db.from("advance_day_entries").select("date,field,amount").order("id").range(a, b),
    ),
    all((a, b) => db.from("advance_cash_additions").select("date,amount").order("id").range(a, b)),
    all((a, b) =>
      db.from("buyer_payments").select("buyer_id,date,for_date,amount,chalan_id,note").order("id").range(a, b),
    ),
    all((a, b) => db.from("salary_entries").select("date,amount").order("id").range(a, b)),
    all((a, b) =>
      db.from("buyers").select("id,name,address,phone,active,hidden_at").order("id").range(a, b),
    ),
    all((a, b) =>
      db
        .from("buyer_nonrefundable")
        .select("buyer_id,date,amount")
        .gt("amount", 0)
        .order("id")
        .range(a, b),
    ),
    all((a, b) =>
      db
        .rpc("dag_entries_all" as "dag_entries", { _until: "9999-12-31" })
        .order("buyer_id")
        .order("entry_date")
        .range(a, b),
    ),
    rpc("advance_ledger", { _from: "2000-01-01", _to: "9999-12-31" }),
  ]);
  if (ledger.error) throw new Error("rpc failed");
  return {
    today,
    chalans,
    dailyExpenses,
    advanceEntries,
    dayEntries,
    cashAdditions,
    // Paid on a chalan → আজকের নগদ বিক্রি; paid on the দাগ page → পুর্বের জের আদায়.
    chalanCash: payments.filter((p) => p.chalan_id !== null),
    dagCollect: payments.filter((p) => p.chalan_id === null),
    salary,
    buyers,
    nonrefundable,
    targeted: payments.filter((p) => p.for_date !== null),
    dagEntries: dag,
    ledger: ledger.data as ReportData["ledger"],
  };
}
