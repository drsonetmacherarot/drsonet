CREATE OR REPLACE FUNCTION public.normalize_buyer_name(_name text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT lower(regexp_replace(translate(btrim(coalesce(_name,'')), '০১২৩৪৫৬৭৮৯', '0123456789'), '\s+', ' ', 'g'))
$$;

CREATE UNIQUE INDEX IF NOT EXISTS buyers_normalized_name_unique ON public.buyers (public.normalize_buyer_name(name));
CREATE INDEX IF NOT EXISTS chalans_date_index ON public.chalans (date);

CREATE TABLE public.buyer_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.buyers(id) ON DELETE CASCADE,
  date date NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0 AND amount <= 100000000),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_payments TO authenticated;
GRANT ALL ON public.buyer_payments TO service_role;
ALTER TABLE public.buyer_payments ENABLE ROW LEVEL SECURITY;
CREATE INDEX buyer_payments_buyer_date_index ON public.buyer_payments (buyer_id, date);
CREATE POLICY payments_read ON public.buyer_payments FOR SELECT TO authenticated USING (public.has_module_permission('dues','view'));
CREATE POLICY payments_create ON public.buyer_payments FOR INSERT TO authenticated WITH CHECK ((public.has_module_permission('dues','create') OR public.has_module_permission('dues','edit')) AND created_by = auth.uid());
CREATE POLICY payments_edit ON public.buyer_payments FOR UPDATE TO authenticated USING (public.has_module_permission('dues','edit')) WITH CHECK (public.has_module_permission('dues','edit'));
CREATE POLICY payments_delete ON public.buyer_payments FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

CREATE OR REPLACE FUNCTION public.log_buyer_payment() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.activity_log(user_id, action, table_name, record_id)
  VALUES (auth.uid(), CASE TG_OP WHEN 'INSERT' THEN 'জমা যোগ' WHEN 'UPDATE' THEN 'জমা সম্পাদনা' ELSE 'জমা মুছে ফেলা' END,
          'buyer_payments', coalesce(NEW.id, OLD.id));
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER buyer_payments_log AFTER INSERT OR UPDATE OR DELETE ON public.buyer_payments
FOR EACH ROW EXECUTE FUNCTION public.log_buyer_payment();

-- Auto-create buyers named in chalan rows.
CREATE OR REPLACE FUNCTION public.create_chalan_buyers() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.buyers(name, created_by)
  SELECT DISTINCT ON (public.normalize_buyer_name(i->>'buyer')) regexp_replace(btrim(i->>'buyer'), '\s+', ' ', 'g'), NEW.created_by
  FROM jsonb_array_elements(NEW.items) i
  WHERE btrim(coalesce(i->>'buyer','')) <> ''
    AND NOT EXISTS (SELECT 1 FROM public.buyers b WHERE public.normalize_buyer_name(b.name) = public.normalize_buyer_name(i->>'buyer'))
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END $$;
CREATE TRIGGER chalans_create_buyers AFTER INSERT OR UPDATE OF items ON public.chalans
FOR EACH ROW EXECUTE FUNCTION public.create_chalan_buyers();

-- Move chalan rows from one buyer name to another.
CREATE OR REPLACE FUNCTION public.rewrite_buyer_name(_old text, _new text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.chalans c SET items = (
    SELECT jsonb_agg(CASE WHEN public.normalize_buyer_name(i->>'buyer') = public.normalize_buyer_name(_old)
                     THEN jsonb_set(i, '{buyer}', to_jsonb(_new)) ELSE i END ORDER BY ord)
    FROM jsonb_array_elements(c.items) WITH ORDINALITY AS t(i, ord))
  WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(c.items) i WHERE public.normalize_buyer_name(i->>'buyer') = public.normalize_buyer_name(_old));
END $$;
REVOKE EXECUTE ON FUNCTION public.rewrite_buyer_name(text, text) FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.buyer_renamed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.normalize_buyer_name(NEW.name) IS DISTINCT FROM public.normalize_buyer_name(OLD.name) OR NEW.name <> OLD.name THEN
    PERFORM public.rewrite_buyer_name(OLD.name, NEW.name);
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER buyers_renamed AFTER UPDATE OF name ON public.buyers
FOR EACH ROW EXECUTE FUNCTION public.buyer_renamed();

CREATE OR REPLACE FUNCTION public.merge_buyers(_keep uuid, _drop uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE keep_name text; drop_name text;
BEGIN
  IF NOT (public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'admin')) THEN RAISE EXCEPTION 'Only admin can merge'; END IF;
  IF _keep = _drop THEN RAISE EXCEPTION 'Same buyer'; END IF;
  SELECT name INTO keep_name FROM public.buyers WHERE id = _keep;
  SELECT name INTO drop_name FROM public.buyers WHERE id = _drop;
  IF keep_name IS NULL OR drop_name IS NULL THEN RAISE EXCEPTION 'Buyer not found'; END IF;
  UPDATE public.buyer_payments SET buyer_id = _keep WHERE buyer_id = _drop;
  PERFORM public.rewrite_buyer_name(drop_name, keep_name);
  DELETE FROM public.buyers WHERE id = _drop;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id) VALUES (auth.uid(), 'পাইকার একত্র', 'buyers', _keep);
END $$;
REVOKE EXECUTE ON FUNCTION public.merge_buyers(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.merge_buyers(uuid, uuid) TO authenticated;

-- Per buyer per date: chalan line totals (exact) and payments, up to a date.
CREATE OR REPLACE FUNCTION public.dag_entries(_until date) RETURNS TABLE(buyer_id uuid, entry_date date, charge numeric, paid numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_module_permission('dues','view') THEN RAISE EXCEPTION 'No permission'; END IF;
  RETURN QUERY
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
  )
  SELECT bid, d, sum(amt), sum(p) FROM merged GROUP BY bid, d;
END $$;
REVOKE EXECUTE ON FUNCTION public.dag_entries(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.dag_entries(date) TO authenticated;

CREATE OR REPLACE FUNCTION public.dag_lines(_buyer uuid, _from date, _to date)
RETURNS TABLE(chalan_id uuid, number integer, date date, supplier_name text, fish text, weight numeric, rate numeric, exact numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT (public.has_module_permission('dues','view') OR public.has_module_permission('buyers','view')) THEN RAISE EXCEPTION 'No permission'; END IF;
  RETURN QUERY
  SELECT c.id, c.number, c.date, c.supplier_name, i->>'fish',
    (i->>'kg')::numeric + (i->>'fraction')::numeric, (i->>'rate')::numeric,
    coalesce((i->>'exact')::numeric, round(((i->>'kg')::numeric + (i->>'fraction')::numeric) * (i->>'rate')::numeric, 8))
  FROM public.chalans c
  CROSS JOIN LATERAL jsonb_array_elements(c.items) i
  JOIN public.buyers b ON b.id = _buyer AND public.normalize_buyer_name(b.name) = public.normalize_buyer_name(i->>'buyer')
  WHERE NOT c.deleted AND c.date BETWEEN _from AND _to
  ORDER BY c.date DESC, c.number DESC NULLS LAST;
END $$;
REVOKE EXECUTE ON FUNCTION public.dag_lines(uuid, date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.dag_lines(uuid, date, date) TO authenticated;