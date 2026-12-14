-- দাগ অফেরতযোগ্য: one amount per buyer per day, typed on the দাগ page. It is an expense only:
-- it feeds the আয় ব্যয় অফের column and the owner dashboard's expenses, and does NOT change the
-- buyer's অবশিষ্ট (dag_entries ignores it). Clearing a cell stores 0.
CREATE TABLE public.buyer_nonrefundable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  buyer_id uuid NOT NULL REFERENCES public.buyers(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, buyer_id)
);
CREATE INDEX buyer_nonrefundable_buyer_idx ON public.buyer_nonrefundable (buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_nonrefundable TO authenticated;
GRANT ALL ON public.buyer_nonrefundable TO service_role;
ALTER TABLE public.buyer_nonrefundable ENABLE ROW LEVEL SECURITY;
-- Read by the দাগ page and by the আয় ব্যয় sheet (অফের).
CREATE POLICY buyer_nonrefundable_read ON public.buyer_nonrefundable FOR SELECT TO authenticated
  USING ((select public.has_module_permission('dues','view')) OR (select public.has_module_permission('expenses','view')));
CREATE POLICY buyer_nonrefundable_create ON public.buyer_nonrefundable FOR INSERT TO authenticated
  WITH CHECK (((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit'))) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_nonrefundable_edit ON public.buyer_nonrefundable FOR UPDATE TO authenticated
  USING ((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit')))
  WITH CHECK (((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit'))) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_nonrefundable_delete ON public.buyer_nonrefundable FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- Merging buyers carries their অফেরতযোগ্য along (same day amounts add up).
CREATE OR REPLACE FUNCTION public.merge_buyers(_keep uuid, _drop uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE keep_name text; drop_name text;
BEGIN
  IF NOT (public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION 'Only admin can merge'; END IF;
  IF _keep = _drop THEN RAISE EXCEPTION 'Same buyer'; END IF;
  SELECT name INTO keep_name FROM public.buyers WHERE id = _keep;
  SELECT name INTO drop_name FROM public.buyers WHERE id = _drop;
  IF keep_name IS NULL OR drop_name IS NULL THEN RAISE EXCEPTION 'Buyer not found'; END IF;
  UPDATE public.buyer_payments SET buyer_id = _keep WHERE buyer_id = _drop;
  INSERT INTO public.buyer_nonrefundable(date, buyer_id, amount, updated_by, updated_at)
    SELECT date, _keep, amount, updated_by, updated_at FROM public.buyer_nonrefundable WHERE buyer_id = _drop
    ON CONFLICT (date, buyer_id) DO UPDATE SET amount = public.buyer_nonrefundable.amount + excluded.amount, updated_at = now();
  DELETE FROM public.buyer_nonrefundable WHERE buyer_id = _drop;
  PERFORM public.rewrite_buyer_name(drop_name, keep_name);
  DELETE FROM public.buyers WHERE id = _drop;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id) VALUES (auth.uid(), 'পাইকার একত্র', 'buyers', _keep);
END $function$;

-- Owner dashboard expenses include দাগ অফেরতযোগ্য.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
 RETURNS TABLE(advance_income numeric, today_advance_income numeric, advance_expenses numeric, today_advance_expenses numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  ), n AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.buyer_nonrefundable
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses + s.expenses + n.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses + n.day_expenses
  FROM e, d, s, n;
END;
$function$;
