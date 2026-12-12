CREATE TABLE public.advance_cash_additions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 date date NOT NULL,
 amount numeric NOT NULL CHECK (amount > 0 AND amount <= 100000000),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advance_cash_additions_date_idx ON public.advance_cash_additions(date, created_at);
CREATE INDEX advance_cash_additions_creator_idx ON public.advance_cash_additions(created_by);
GRANT SELECT, INSERT, DELETE ON public.advance_cash_additions TO authenticated;
GRANT ALL ON public.advance_cash_additions TO service_role;
ALTER TABLE public.advance_cash_additions ENABLE ROW LEVEL SECURITY;
CREATE POLICY cash_additions_read ON public.advance_cash_additions FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY cash_additions_create ON public.advance_cash_additions FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))) AND created_by=(select auth.uid()));
CREATE POLICY cash_additions_delete ON public.advance_cash_additions FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));