## Hosting

- Hosted on Cloudflare Workers (Nitro `cloudflare-module` preset, see `vite.config.ts`) with a self-managed Supabase project.
- Database schema lives in `drizzle/migrations/`; `supabase/setup.sql` is all migrations concatenated in order for a fresh project. Add new changes as a new migration file and also append them to a new SQL file for the Supabase SQL editor.
- Public env (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) is in `.env`; `SUPABASE_SERVICE_ROLE_KEY` is a Cloudflare secret only.


## Application architecture

- Public sign-in and one-time setup live at top-level; private screens live under the client-only authenticated layout so SSR cannot gate browser-held sessions.
- Privileged account changes use authenticated TanStack server functions with active admin-role checks; never sign in on the service client.
- User identity is synthetic email derived from normalized mobile; use shared validation for client and server, and admin mobile edits update both auth email and profile phone to keep identity consistent.
- Roles are separate from profiles and all application tables use active-user RLS; bootstrap claim is atomic and service-only to prevent concurrent owner creation.
- Theme preference alone uses local browser storage; business records and permissions belong in Supabase.
- Home-screen support is manifest-only; no offline cache or service worker because offline operation was not requested.
- Chalans store header, line items, commission rate and manual সুট (in the legacy extra column) in one row; the database trigger recomputes all charges (fixed association, per-maund tax/labor rounded up to the next 10 taka, % commission, সুট) and numbers are assigned only on first print via assign_chalan_number so the serial counts printed chalans only; serials restart at 1 per chalan date (unique per date, max 10,000). Only admins can soft-delete chalans (DB trigger guard + activity log); payments remain as buyer credit. A chalan number can be typed when creating a chalan or changed later by users with chalan edit permission (1–10,000, unique per date; once set it cannot be cleared); left blank, it is assigned at first print.
- Chalan query keys share a prefix; invalidate them after changes so invoice details, lists and dashboard summaries read the same persisted source.
- The per-chalan পাইকারদের নগদ গ্রহণ editor was removed from the chalan page (its get/save RPCs remain in the database, unused). Printed-chalan cash uses linked buyer_payments, never copied balances; RPCs check chalan access and serialize writes per chalan. Manager adds linked collections to আজকের নগদ বিক্রি by payment date, not owner revenue or a separate cash line. Invalidate chalan-cash, dag, buyer and advance queries after payment edits.
- Manager repeatable cash additions use advance_cash_additions with client-generated idempotency IDs and a database aggregate for all totals; load only recent additions. Retain legacy extras in totals but hide their two inputs.
- Manager surplus and water are daily advance_day_entries fields; both add to cash in hand through calculateAdvanceDay, so edits replace the saved amounts instead of creating repeated additions.
- Nullable tax/labor overrides store independent manual charges on chalans; null retains weight-based defaults, and both the database trigger and shared receipt/editor calculation honor them so totals stay consistent.
- Buyers are matched by normalize_buyer_name (trim, collapsed spaces, Bengali→English digits, lowercase) in SQL and TS; chalan rows auto-create missing buyers via trigger, renames/merges rewrite chalan item names so ledgers stay linked.
- দাগ (/dag) is computed live from chalans + buyer_payments via dag_entries(); FIFO settlement and old-date columns are in src/lib/dag.ts (tested); no copied chalan data. New/old amounts are edited through their source chalans, buyer details and জমা have direct editors, totals/remaining stay calculated, and only admin deletes payments.
- Invoice print and download rasterize a separate off-screen ChalanReceipt (sample-chalan layout with banner) edge to edge at 1036pt width with content-driven height via the dynamically loaded browser PDF renderer, preserving Bengali glyphs; the on-screen editor form is not printed; print uses a hidden same-page iframe (blob tabs get blocked by Chrome/extensions). Save responses seed the detail cache and invalidate other views without awaiting refetches.

- Supplier pages (/suppliers daily list, /supplier-ledger directory + ledger) derive entirely from saved chalans grouped by normalized supplier_name; no supplier table.
- আয় ব্যয় (/expenses) is a monthly day-by-day sheet: chalan columns are summed live from chalans; every other column is a manual amount in daily_expenses (date, field) — column list in src/lib/expenses.ts.
- সুট is entered only on printed chalans (number set), is never shown on the printed receipt (receipt totals exclude it), still counts in the chalan's expenses/net, and fills the আয় ব্যয় সুট column (CHALAN_FED_COLUMNS) read-only from chalans.extra.
- অগ্রিম (/advance) is a fully manual daily sheet: rows are supplier names typed by staff, every amount is stored in advance_entries (date, supplier, field); the separate daily closing account is stored in advance_day_entries (date, field) and its subtotals/final cash are calculated by src/lib/advance.ts. Any active user can view/add/edit both (admin-only delete) — field lists and closing formula are in src/lib/advance.ts.
- The owner dashboard uses admin-only owner_dashboard_summary() + owner_dashboard_advance_summary(): chalan expenses are income (never expense); advance cash/old/advance collections are income and advance paid/debt/purchase/misc are expenses. Daily values are Dhaka-today, overall all-time. Weight shows kg and মণ (40 kg). Chalan, manual-expense and advance writes invalidate its query.
