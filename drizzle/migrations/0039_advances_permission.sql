-- ম্যানাজার (advance sheet, day closing, cash additions) and বেতন follow the owner's "advances"
-- permission instead of letting every active user in. The আয় ব্যয় sheet is built from these
-- tables, so users who may view আয় ব্যয় can still read them. Deleting stays admin-only.
-- advance_ledger and advance_name_suggestions run as the caller, so these rules cover them too.

DROP POLICY IF EXISTS advance_read ON public.advance_entries;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS advance_create ON public.advance_entries;
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS advance_edit ON public.advance_entries;
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS advance_day_read ON public.advance_day_entries;
CREATE POLICY advance_day_read ON public.advance_day_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS advance_day_create ON public.advance_day_entries;
CREATE POLICY advance_day_create ON public.advance_day_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS advance_day_edit ON public.advance_day_entries;
CREATE POLICY advance_day_edit ON public.advance_day_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS cash_additions_read ON public.advance_cash_additions;
CREATE POLICY cash_additions_read ON public.advance_cash_additions FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS cash_additions_create ON public.advance_cash_additions;
CREATE POLICY cash_additions_create ON public.advance_cash_additions FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) AND created_by = (select auth.uid()));

DROP POLICY IF EXISTS salary_staff_read ON public.salary_staff;
CREATE POLICY salary_staff_read ON public.salary_staff FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_staff_create ON public.salary_staff;
CREATE POLICY salary_staff_create ON public.salary_staff FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_staff_edit ON public.salary_staff;
CREATE POLICY salary_staff_edit ON public.salary_staff FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS salary_entries_read ON public.salary_entries;
CREATE POLICY salary_entries_read ON public.salary_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_entries_create ON public.salary_entries;
CREATE POLICY salary_entries_create ON public.salary_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_entries_edit ON public.salary_entries;
CREATE POLICY salary_entries_edit ON public.salary_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS salary_attendance_read ON public.salary_attendance;
CREATE POLICY salary_attendance_read ON public.salary_attendance FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_attendance_create ON public.salary_attendance;
CREATE POLICY salary_attendance_create ON public.salary_attendance FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_attendance_edit ON public.salary_attendance;
CREATE POLICY salary_attendance_edit ON public.salary_attendance FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));
