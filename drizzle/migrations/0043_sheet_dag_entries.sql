-- The Google Sheet's দাগ / দাগ খতিয়ান tabs need every buyer's দাগ entries without a signed-in user.
-- dag_entries_all holds the query (service role only); dag_entries keeps its permission check and uses it.
CREATE OR REPLACE FUNCTION public.dag_entries_all(_until date)
 RETURNS TABLE(buyer_id uuid, entry_date date, charge numeric, paid numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH lines AS (
    SELECT b.id AS bid, c.date AS d,
      coalesce((i->>'exact')::numeric, round(((i->>'kg')::numeric + (i->>'fraction')::numeric) * (i->>'rate')::numeric, 8)) AS amt
    FROM public.chalans c
    CROSS JOIN LATERAL jsonb_array_elements(c.items) i
    JOIN public.buyers b ON public.normalize_buyer_name(b.name) = public.normalize_buyer_name(i->>'buyer')
    WHERE NOT c.deleted AND c.date <= _until
  ), merged AS (
    SELECT bid, d, amt, 0::numeric AS p FROM lines
    UNION ALL
    SELECT bp.buyer_id, bp.date, 0, bp.amount FROM public.buyer_payments bp WHERE bp.date <= _until
    UNION ALL
    SELECT n.buyer_id, n.date, -n.amount, 0 FROM public.buyer_nonrefundable n WHERE n.date <= _until AND n.amount > 0
  )
  SELECT bid, d, sum(amt), sum(p) FROM merged GROUP BY bid, d;
$function$;
REVOKE ALL ON FUNCTION public.dag_entries_all(date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dag_entries_all(date) TO service_role;

CREATE OR REPLACE FUNCTION public.dag_entries(_until date)
 RETURNS TABLE(buyer_id uuid, entry_date date, charge numeric, paid numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_module_permission('dues','view') THEN RAISE EXCEPTION 'No permission'; END IF;
  RETURN QUERY SELECT * FROM public.dag_entries_all(_until);
END $function$;
