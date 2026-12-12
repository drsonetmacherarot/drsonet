DROP POLICY advance_read ON public.advance_entries;
DROP POLICY advance_create ON public.advance_entries;
DROP POLICY advance_edit ON public.advance_entries;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));