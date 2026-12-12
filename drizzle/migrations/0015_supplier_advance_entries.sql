CREATE TABLE public.advance_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 date date NOT NULL,
 supplier text NOT NULL,
 field text NOT NULL,
 amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
 updated_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (date, supplier, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advance_entries TO authenticated;
GRANT ALL ON public.advance_entries TO service_role;
ALTER TABLE public.advance_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING (public.has_module_permission('expenses','view'));
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK (public.has_module_permission('expenses','create') OR public.has_module_permission('expenses','edit'));
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING (public.has_module_permission('expenses','edit')) WITH CHECK (public.has_module_permission('expenses','edit'));
CREATE POLICY advance_delete ON public.advance_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));