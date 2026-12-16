-- পুরো দিনের হিসাব আজকের বিবিধ is now the বিক্রেতাদের হিসাব মোট বিবিধ (computed, not typed). Those
-- বিবিধ amounts are already counted as expenses from advance_entries, so the dashboard no longer adds
-- a typed advance_day_entries `misc` (it would count the same money twice).
-- পুর্বের জের আদায় is likewise the day's দাগ জমা (buyer_payments not made on a chalan), so the
-- dashboard counts those payments instead of a typed `old_collect`. Its অগ্রিম আদায় is the
-- বিক্রেতাদের হিসাব অগ্রিম আদায় lines, already counted from advance_entries, so a typed
-- `advance_collect` is no longer added either.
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
      coalesce(sum(amount) FILTER (WHERE field = 'cash_sales'), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field = 'cash_sales'), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase')), 0)::numeric AS day_expenses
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
  ), p AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income
    FROM public.buyer_payments
    WHERE chalan_id IS NULL
  )
  SELECT
    e.income + d.income + p.income,
    e.day_income + d.day_income + p.day_income,
    e.expenses + d.expenses + s.expenses + n.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses + n.day_expenses
  FROM e, d, s, n, p;
END;
$function$;
