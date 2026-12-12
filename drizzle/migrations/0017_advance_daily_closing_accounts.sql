CREATE TABLE public.advance_day_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  field text NOT NULL CHECK (field IN ('opening_cash', 'cash_sales', 'old_collect', 'advance_collect', 'debt_payment', 'purchase', 'misc', 'extra_1', 'extra_2', 'total_due')),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advance_day_entries TO authenticated;
GRANT ALL ON public.advance_day_entries TO service_role;
ALTER TABLE public.advance_day_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY advance_day_read ON public.advance_day_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_create ON public.advance_day_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_edit ON public.advance_day_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_delete ON public.advance_day_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));