-- পাইকারের দর: the arot sells only at multiples of ৳5. A chalan rate between them (from সুট taken off
-- the supplier) goes up to the next ৫ for the buyer: ১১১–১১৪ → ১১৫, ১১৬–১১৯ → ১২০; ১১৫ stays.
-- দাগ dues and the দাগ chalan lines use it for every chalan, old and new. The chalan itself (the
-- supplier's account) keeps its own rate. Same rule as buyerRate in src/lib/chalan-schema.ts.
CREATE OR REPLACE FUNCTION public.buyer_rate(_rate numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ SELECT CASE WHEN _rate IS NULL OR _rate <= 0 THEN _rate ELSE ceil(round(_rate / 5, 8)) * 5 END $function$;

CREATE OR REPLACE FUNCTION public.dag_entries_all(_until date)
 RETURNS TABLE(buyer_id uuid, entry_date date, charge numeric, paid numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  WITH lines AS (
    SELECT b.id AS bid, c.date AS d,
      round(((i->>'kg')::numeric + (i->>'fraction')::numeric) * public.buyer_rate((i->>'rate')::numeric), 8) AS amt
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

CREATE OR REPLACE FUNCTION public.dag_lines(_buyer uuid, _from date, _to date)
 RETURNS TABLE(chalan_id uuid, number integer, date date, supplier_name text, fish text, weight numeric, rate numeric, exact numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (public.has_module_permission('dues','view') OR public.has_module_permission('buyers','view')) THEN RAISE EXCEPTION 'No permission'; END IF;
  RETURN QUERY
  SELECT c.id, c.number, c.date, c.supplier_name, i->>'fish',
    (i->>'kg')::numeric + (i->>'fraction')::numeric, public.buyer_rate((i->>'rate')::numeric),
    round(((i->>'kg')::numeric + (i->>'fraction')::numeric) * public.buyer_rate((i->>'rate')::numeric), 8)
  FROM public.chalans c
  CROSS JOIN LATERAL jsonb_array_elements(c.items) i
  JOIN public.buyers b ON b.id = _buyer AND public.normalize_buyer_name(b.name) = public.normalize_buyer_name(i->>'buyer')
  WHERE NOT c.deleted AND c.date BETWEEN _from AND _to
  ORDER BY c.date DESC, c.number DESC NULLS LAST;
END $function$;
