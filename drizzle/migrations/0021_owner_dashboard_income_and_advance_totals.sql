CREATE OR REPLACE FUNCTION public.owner_dashboard_summary()
RETURNS TABLE(
  total_weight numeric,
  chalan_count bigint,
  total_income numeric,
  chalan_expenses numeric,
  today_income numeric,
  today_chalan_expenses numeric,
  manual_expenses numeric,
  today_manual_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH c AS (
    SELECT
      coalesce(sum(weight) FILTER (WHERE date = dhaka_today), 0)::numeric AS weight,
      count(*) FILTER (WHERE date = dhaka_today)::bigint AS count,
      coalesce(sum(expenses), 0)::numeric AS income,
      coalesce(sum(expenses) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income
    FROM public.chalans
    WHERE NOT deleted
  ), m AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.daily_expenses
  )
  SELECT
    c.weight,
    c.count,
    c.income,
    0::numeric,
    c.day_income,
    0::numeric,
    m.expenses,
    m.day_expenses
  FROM c, m;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_summary() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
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
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('advance_paid', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('advance_paid', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;