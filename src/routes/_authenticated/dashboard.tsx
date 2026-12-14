import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { chalansOptions } from "@/lib/chalan-queries";
import { getOwnerDashboard } from "@/lib/dashboard.functions";
import { bn, dhakaDate, maundText } from "@/lib/chalan-schema";
import { useState, useEffect } from "react";
import {
  ReceiptText,
  BookOpen,
  UsersRound,
  Truck,
  ContactRound,
  Wallet,
  HandCoins,
  Settings,
  Plus,
  ArrowUpRight,
  ChartNoAxesCombined,
  NotebookText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Workspace, useAccess } from "@/components/workspace";
import { modules } from "@/lib/account-schema";
import { toast } from "sonner";
const ownerDashboardOptions = queryOptions({
  queryKey: ["dashboard", "owner"],
  queryFn: () => getOwnerDashboard(),
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: async ({ context }) => {
    const { getAccess } = await import("@/lib/accounts.functions");
    const access = await getAccess();
    if (access.isAdmin || access.permissions.some((p) => p.module === "chalans" && p.can_view))
      await context.queryClient.ensureQueryData(chalansOptions);
    if (access.isAdmin) await context.queryClient.ensureQueryData(ownerDashboardOptions);
  },
  head: () => ({
    meta: [
      { title: "ড্যাশবোর্ড | ডাঃ সনেট মাছের আড়ৎ" },
      { name: "description", content: "আপনার আড়তের দৈনিক হিসাব ও ব্যবসার সারসংক্ষেপ।" },
      { property: "og:title", content: "আড়তের ড্যাশবোর্ড" },
      { property: "og:description", content: "দৈনিক ব্যবসা ও হিসাব ব্যবস্থাপনা।" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Dashboard,
});
const icons = [ReceiptText, BookOpen, UsersRound, Truck, ContactRound, Wallet, HandCoins];
function Dashboard() {
  const { data } = useAccess();
  const navigate = useNavigate();
  const canViewChalans =
    data?.isAdmin || data?.permissions.some((p) => p.module === "chalans" && p.can_view);
  const [today, setToday] = useState("");
  useEffect(
    () =>
      setToday(
        new Date().toLocaleDateString("bn-BD", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
          timeZone: "Asia/Dhaka",
        }),
      ),
    [],
  );
  return (
    <Workspace title={`স্বাগতম, ${data?.profile.name ?? ""}`} caption={today}>
      {data?.isAdmin ? (
        <OwnerSummary />
      ) : canViewChalans ? (
        <ChalanSummary />
      ) : (
        <section className="summary-hero">
          <p>দৈনিক হিসাব দেখার অনুমতি নেই</p>
        </section>
      )}
      <div className="mt-7 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">আপনার কর্মক্ষেত্র</h2>
        <Button
          className="quick-chalan-action"
          disabled={
            !data?.isAdmin && !data?.permissions.some((p) => p.module === "chalans" && p.can_create)
          }
          onClick={() => void navigate({ to: "/chalans/new" })}
        >
          <Plus />
          নতুন চালান
        </Button>
      </div>
      <div className="module-grid">
        {modules
          .filter(
            ([id]) => data?.isAdmin || data?.permissions.some((p) => p.module === id && p.can_view),
          )
          .map(([id, label]) => {
            const Icon = icons[modules.findIndex(([m]) => m === id)] ?? ReceiptText;
            return (
              <Button
                variant="ghost"
                key={id}
                className="module-tile h-auto whitespace-normal"
                onClick={() => {
                  const to = (
                    {
                      chalans: "/chalans",
                      dues: "/dag",
                      buyers: "/dues",
                      "supplier-invoices": "/suppliers",
                      suppliers: "/supplier-ledger",
                      expenses: "/expenses",
                      advances: "/advance",
                    } as const
                  )[id];
                  if (to) void navigate({ to });
                  else toast(`${label} পরবর্তী ধাপে যুক্ত হবে`);
                }}
              >
                <div className="flex w-full items-center justify-between">
                  <div className="module-icon">
                    <Icon size={23} />
                  </div>
                  <ArrowUpRight size={17} className="text-muted-foreground" />
                </div>
                <span className="w-full">{label}</span>
              </Button>
            );
          })}
        {(data?.isAdmin ||
          data?.permissions.some((p) => p.module === "advances" && p.can_view)) && (
          <Button asChild variant="ghost" className="module-tile h-auto whitespace-normal">
            <Link to="/advance-ledger">
              <div className="flex w-full items-center justify-between">
                <div className="module-icon">
                  <NotebookText size={23} />
                </div>
                <ArrowUpRight size={17} className="text-muted-foreground" />
              </div>
              <span className="w-full">অগ্রিম খাতা</span>
            </Link>
          </Button>
        )}
        {data?.isAdmin && (
          <>
            <Button asChild variant="ghost" className="module-tile h-auto">
              <Link to="/users">
                <div className="module-icon">
                  <UsersRound />
                </div>
                <span>ব্যবহারকারী</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" className="module-tile h-auto">
              <Link to="/settings">
                <div className="module-icon">
                  <Settings />
                </div>
                <span>সেটিংস</span>
              </Link>
            </Button>
          </>
        )}
      </div>
      {canViewChalans && <RecentChalans />}
    </Workspace>
  );
}
function OwnerSummary() {
  const { data } = useSuspenseQuery(ownerDashboardOptions);
  const monthLabel = new Date(`${data.month}-01T00:00:00`).toLocaleDateString("bn-BD", {
    month: "long",
    year: "numeric",
  });
  const values = [
    {
      label: "আজকের ওজন (কেজি)",
      value: bn(data.todayWeight),
      detail: maundText(data.todayWeight),
    },
    { label: "আজকের চালান সংখ্যা", value: bn(data.todayChalanCount), detail: "" },
    { label: "আজকের মোট আয়", value: `৳ ${bn(data.todayIncome)}`, detail: "" },
    { label: "আজকের মোট ব্যয়", value: `৳ ${bn(data.todayExpenses)}`, detail: "" },
    { label: "এই মাসের আয়", value: `৳ ${bn(data.monthIncome)}`, detail: monthLabel },
    { label: "এই মাসের ব্যয়", value: `৳ ${bn(data.monthExpenses)}`, detail: monthLabel },
    { label: "মোট আয়", value: `৳ ${bn(data.totalIncome)}`, detail: "" },
    { label: "মোট ব্যয়", value: `৳ ${bn(data.totalExpenses)}`, detail: "" },
  ];

  return (
    <section className="summary-hero" aria-label="মালিকের হিসাবের সারসংক্ষেপ">
      <div className="flex justify-between gap-3">
        <div className="text-lg font-medium">মালিকের সারসংক্ষেপ</div>
        <span>সর্বমোট, এই মাস ও আজ</span>
      </div>
      <div className="summary-grid owner-summary-grid">
        {values.map((item) => (
          <div key={item.label}>
            <div className="summary-value">{item.value}</div>
            <div className="summary-label">{item.label}</div>
            {item.detail && <div className="summary-label mt-1">{item.detail}</div>}
          </div>
        ))}
      </div>
    </section>
  );
}
function ChalanSummary() {
  const { data } = useSuspenseQuery(chalansOptions);
  const rows = data.filter((r) => r.date === dhakaDate());
  const values = [
    rows.reduce((s, r) => s + r.weight, 0),
    rows.reduce((s, r) => s + r.gross, 0),
    rows.reduce((s, r) => s + r.expenses, 0),
    rows.reduce((s, r) => s + r.net, 0),
    rows.length,
  ];
  return (
    <section className="summary-hero">
      <div className="flex justify-between">
        <div className="text-lg font-medium">আজকের সারসংক্ষেপ</div>
        <span>আজ</span>
      </div>
      <div className="summary-grid">
        {["মোট ওজন", "মোট কাচা", "মোট খরচ", "মোট পাকা", "চালান সংখ্যা"].map((label, i) => (
          <div key={label}>
            <div className="summary-value">
              {i > 0 && i < 4 ? "৳ " : ""}
              {bn(values[i] ?? 0)}
              {i === 0 ? " কেজি" : ""}
            </div>
            <div className="summary-label">{label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
function RecentChalans() {
  const { data } = useSuspenseQuery(chalansOptions);
  return (
    <>
      <h2 className="section-head">সাম্প্রতিক চালান</h2>
      {data.length ? (
        <div className="grid gap-3">
          {data.slice(0, 5).map((row) => (
            <Link
              to="/chalans/$id"
              params={{ id: row.id }}
              key={row.id}
              className="flex justify-between gap-3 border-b border-border py-3"
            >
              <span>
                {row.number === null ? "" : `#${bn(row.number)} · `} {row.supplier_name}
              </span>
              <strong>৳ {bn(row.net)}</strong>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-section">
          <ChartNoAxesCombined size={42} />
          <p>এখনও কোনো চালান নেই</p>
        </div>
      )}
    </>
  );
}
