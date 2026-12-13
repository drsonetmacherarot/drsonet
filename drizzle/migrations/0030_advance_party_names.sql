-- অগ্রিম প্রদান / অগ্রিম আদায়: name of the supplier who took or repaid the advance.
-- NULL means the row's own supplier.
ALTER TABLE public.advance_entries ADD COLUMN IF NOT EXISTS party text
  CHECK (party IS NULL OR char_length(party) BETWEEN 1 AND 200);

-- Name suggestions for the supplier sheet: every supplier seen on a chalan or given an advance,
-- with the advance still outstanding up to _date (given − collected).
CREATE OR REPLACE FUNCTION public.advance_name_suggestions(_date date)
RETURNS TABLE(name text, balance numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH names AS (
    SELECT btrim(regexp_replace(supplier_name, '\s+', ' ', 'g')) AS name
    FROM public.chalans WHERE NOT deleted
    UNION ALL
    SELECT coalesce(party, supplier) FROM public.advance_entries
    WHERE field IN ('advance_paid', 'advance_collect')
  ), keyed AS (
    SELECT lower(name) AS k, min(name) AS name FROM names WHERE name <> '' GROUP BY 1
  ), bal AS (
    SELECT lower(coalesce(party, supplier)) AS k,
      sum(CASE WHEN field = 'advance_paid' THEN amount ELSE -amount END) AS balance
    FROM public.advance_entries
    WHERE field IN ('advance_paid', 'advance_collect') AND date <= _date
    GROUP BY 1
  )
  SELECT keyed.name, coalesce(bal.balance, 0)
  FROM keyed LEFT JOIN bal USING (k)
  ORDER BY keyed.name;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_name_suggestions(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_name_suggestions(date) TO authenticated, service_role;
