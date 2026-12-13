-- অগ্রিম খাতা: every অগ্রিম প্রদান / অগ্রিম আদায় typed on the ম্যানাজার sheet between two dates,
-- named by the party typed next to it (or the row's supplier), with that supplier's latest chalan address.
CREATE OR REPLACE FUNCTION public.advance_ledger(_from date, _to date)
RETURNS TABLE(id uuid, date date, field text, name text, address text, amount numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT e.id, e.date, e.field, coalesce(e.party, e.supplier) AS name,
    coalesce((
      SELECT c.address FROM public.chalans c
      WHERE NOT c.deleted AND btrim(c.address) <> ''
        AND lower(btrim(regexp_replace(c.supplier_name, '\s+', ' ', 'g'))) = lower(coalesce(e.party, e.supplier))
      ORDER BY c.date DESC, c.created_at DESC LIMIT 1
    ), '') AS address,
    e.amount
  FROM public.advance_entries e
  WHERE e.field IN ('advance_paid', 'advance_collect') AND e.amount > 0
    AND e.date BETWEEN _from AND _to
  ORDER BY e.date, e.updated_at;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_ledger(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_ledger(date, date) TO authenticated, service_role;
