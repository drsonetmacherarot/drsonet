CREATE TABLE public.daily_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  field text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_expenses TO authenticated;
GRANT ALL ON public.daily_expenses TO service_role;
ALTER TABLE public.daily_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY expenses_read ON public.daily_expenses FOR SELECT TO authenticated USING (public.has_module_permission('expenses','view'));
CREATE POLICY expenses_create ON public.daily_expenses FOR INSERT TO authenticated WITH CHECK (public.has_module_permission('expenses','create') OR public.has_module_permission('expenses','edit'));
CREATE POLICY expenses_edit ON public.daily_expenses FOR UPDATE TO authenticated USING (public.has_module_permission('expenses','edit')) WITH CHECK (public.has_module_permission('expenses','edit'));
CREATE POLICY expenses_delete ON public.daily_expenses FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));