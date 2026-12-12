# Fish Aarat roadmap

- [ ] Current request: automatically include chalan buyer cash in ম্যানাজারের আজকের নগদ বিক্রি and all later totals exactly once; verify the visible calculation and persistence.

- [x] Added manager উদ্বৃত্ত and পানি inputs, both increasing cash in hand; unit tests and desktop/mobile save/edit/reload checks passed (100 + 50 = 150, edited 200 + 50 = 250).

- [x] Printed chalan per-buyer cash collections use shared buyer payments; save/edit/reload verified, 4000 charge minus 1500 cash showed 2500 remaining in দাগ and manager included 1500 by collection date. Temporary rows removed.
- [x] Replaced manager's two extra inputs with repeatable “নতুন হাতে ক্যাশ যোগ করুন”; 52 + 250 persisted as 302 after reload, desktop/user viewport checked. All totals aggregate in Cloud; legacy additions preserved and temporary rows removed.

- [x] Current request: chalan মোট খরচ is owner income (not expense); dashboard adds all selected অগ্রিম collections/income and advance/debt/purchase/misc expenses to আয় ব্যয়, and অগ্রিম opens /advance. Real totals matched, temporary advance income 680/expense 280 refreshed the cached dashboard, test rows were removed, and unit/browser checks passed.

- [x] Current request: owner login mobile is 01719204121 in both auth and profile; admins can edit login mobile and optionally reset passwords from users. Shared validation, all 52 tests, saved/reloaded users UI and new-number owner dashboard access verified.

- [x] Current request: owner dashboard chalan count and weight are today's values, with weight in kg and মণ (40 kg); all-time income/expenses remain unchanged. Unit tests and desktop/mobile preview checks passed.

- [x] Current request: added a fully manual daily closing account below অগ্রিম with automatic subtotals, deductions, two cash additions, মোট বাকি and final total. The owner's exact example passed unit and browser checks, all saves and reload persistence were verified, and the temporary dated test rows were removed.

- [x] Current request: independently edit chalan খাজনা and কুলি, persist overrides and reflect them in expenses, net and receipts. Rules and preview save/reload tested, including zero and clearing to automatic; temporary chalan removed.

- [x] Current request: দাগ table drops the date columns; one পুরাতন link per buyer opens every old account it has (5 old accounts show 5 rows), each opening that date's chalans. Unit rules tested (5 and 10 accounts) and verified end-to-end in the preview with temporary data, then cleaned up.

- [x] Current request: every buyer on দাগ has an inline জমা input and button; calculations update immediately, the payment saves, and the user remains on দাগ. End-to-end save/reload verified with temporary test data, then cleaned up.

- [x] Current request: give all staff view/create/edit access to দাগ, খতিয়ান, চালান, সাপ্লাইয়ার and সাপ্লাইয়ার খতিয়ান (owner confirmed); delete remains owner-only.
- [x] Current request: buyer details and জমা are editable from দাগ/খতিয়ান; নতুন/পুরাতন open their source chalans for editing, while মোট/অবশিষ্ট remain calculated (owner confirmed).
- [x] Current request: restored a manual সুট charge on chalans, totals and receipts; আয় ব্যয় সুট remains manual. Unit rules, typecheck and read-only browser forms verified.
- [x] Previous request: removed সুট from chalan and receipt, kept সুট manual on আয় ব্যয়, and allowed save/print/PDF with a blank buyer name; rules and database recalculation tested.

- [x] Current request: Correct custom-size print and direct PDF download; verified exported MediaBox at 1036 × 1554 pt, PDF print viewer, saved-data reload, and save confirmation in 0.853 seconds (network-dependent).

- [x] Current request: Add a manual buyer directory, buyer-name-only chalan suggestions, and linked buyer ledgers; verify the complete flow.

- [x] Phase 0: Bengali design, logo, themes, home-screen support.
- [x] Phase 1: Private phone login, first-owner setup, roles, staff permissions, activity log, dashboard.
- [ ] Phase 2: Fish types, buyers, suppliers, charge and invoice settings.
- [ ] Phase 3: Transactional invoices, calculations, printing and sharing.
- [x] Phase 4: দাগ from chalans, জমা, FIFO carry-forward, ledger statement, buyer merge.
- [ ] দাগ extras pending: PDF/Excel export, live realtime push, drag reorder, highlight threshold & exact/rounded setting, suppliers table.
- [ ] Phase 5: Buyer and supplier ledgers.
- [ ] Phase 6: Monthly income/expenses and configurable formulas.
- [ ] Phase 7: Advances and invoice adjustments.

Dashboard summary and recent invoices read saved chalans. Basic invoice creation, editing, search and custom-size printing are implemented; no chalan deletion is offered. Separate master-data management, sharing and remaining Phase 3 actions are pending.
Next milestone: Remaining Phase 2 master data and Phase 3 features. The owner account has been created through the one-time setup and login verified; initial setup is now locked.
