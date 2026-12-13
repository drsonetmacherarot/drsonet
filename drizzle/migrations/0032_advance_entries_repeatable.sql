-- অগ্রিম প্রদান / অগ্রিম আদায় are now added one at a time with the ইনপুট button: each is its own
-- entry "advance_paid:<id>" / "advance_collect:<id>" (the old single fields stay valid).
-- The dashboard, name suggestions and অগ্রিম খাতা count both forms; the ledger reports the base field.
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
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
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

CREATE OR REPLACE FUNCTION public.advance_name_suggestions(_date date)
RETURNS TABLE(name text, balance numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH names AS (
    SELECT btrim(regexp_replace(supplier_name, '\s+', ' ', 'g')) AS name
    FROM public.chalans WHERE NOT deleted
    UNION ALL
    SELECT coalesce(party, supplier) FROM public.advance_entries
    WHERE split_part(field, ':', 1) IN ('advance_paid', 'advance_collect')
  ), keyed AS (
    SELECT lower(name) AS k, min(name) AS name FROM names WHERE name <> '' GROUP BY 1
  ), bal AS (
    SELECT lower(coalesce(party, supplier)) AS k,
      sum(CASE WHEN split_part(field, ':', 1) = 'advance_paid' THEN amount ELSE -amount END) AS balance
    FROM public.advance_entries
    WHERE split_part(field, ':', 1) IN ('advance_paid', 'advance_collect') AND date <= _date
    GROUP BY 1
  )
  SELECT keyed.name, coalesce(bal.balance, 0)
  FROM keyed LEFT JOIN bal USING (k)
  ORDER BY keyed.name;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_name_suggestions(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_name_suggestions(date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.advance_ledger(_from date, _to date)
RETURNS TABLE(id uuid, date date, field text, name text, address text, amount numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT e.id, e.date, split_part(e.field, ':', 1) AS field, coalesce(e.party, e.supplier) AS name,
    coalesce((
      SELECT c.address FROM public.chalans c
      WHERE NOT c.deleted AND btrim(c.address) <> ''
        AND lower(btrim(regexp_replace(c.supplier_name, '\s+', ' ', 'g'))) = lower(coalesce(e.party, e.supplier))
      ORDER BY c.date DESC, c.created_at DESC LIMIT 1
    ), '') AS address,
    e.amount
  FROM public.advance_entries e
  WHERE split_part(e.field, ':', 1) IN ('advance_paid', 'advance_collect') AND e.amount > 0
    AND e.date BETWEEN _from AND _to
  ORDER BY e.date, e.updated_at;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_ledger(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_ledger(date, date) TO authenticated, service_role;
