-- দাগ: (1) a জমা can settle one chosen day's দাগ (for_date) instead of the oldest due first, and
-- (2) a day's দাগ can be edited without touching any chalan: the difference is kept here and added
-- to that day's charge in dag_entries_all.
ALTER TABLE public.buyer_payments ADD COLUMN for_date date;
COMMENT ON COLUMN public.buyer_payments.for_date IS 'The দাগ day this জমা settles; null = oldest due first.';
CREATE INDEX buyer_payments_for_date_idx ON public.buyer_payments (buyer_id, for_date) WHERE for_date IS NOT NULL;

CREATE TABLE public.buyer_dag_edits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.buyers(id) ON DELETE CASCADE,
  date date NOT NULL,
  -- Signed: edited দাগ minus what the chalans and hand-typed দাগ add up to. 0 = not edited.
  amount numeric NOT NULL CHECK (amount >= -100000000 AND amount <= 100000000),
  updated_by uuid NOT NULL DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sheet_seq bigint,
  sheet_changed_at timestamptz,
  UNIQUE (buyer_id, date)
);
CREATE INDEX buyer_dag_edits_sheet_seq_idx ON public.buyer_dag_edits (sheet_seq);
REVOKE ALL ON public.buyer_dag_edits FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_dag_edits TO authenticated;
GRANT ALL ON public.buyer_dag_edits TO service_role;
ALTER TABLE public.buyer_dag_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY buyer_dag_edits_read ON public.buyer_dag_edits FOR SELECT TO authenticated
  USING ((select public.has_module_permission('dues','view')) OR (select public.has_module_permission('buyers','view')));
CREATE POLICY buyer_dag_edits_create ON public.buyer_dag_edits FOR INSERT TO authenticated
  WITH CHECK ((select public.has_module_permission('dues','edit')) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_dag_edits_edit ON public.buyer_dag_edits FOR UPDATE TO authenticated
  USING ((select public.has_module_permission('dues','edit')))
  WITH CHECK ((select public.has_module_permission('dues','edit')) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_dag_edits_delete ON public.buyer_dag_edits FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- কার্যক্রম: "দাগ এডিট — <পাইকার>, <তারিখ>, চালানের চেয়ে ৳<আগে> → ৳<এখন>".
CREATE OR REPLACE FUNCTION public.log_buyer_dag_edit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.buyer_dag_edits := coalesce(NEW, OLD); was numeric := 0; now_is numeric := 0;
BEGIN
  IF TG_OP <> 'INSERT' THEN was := OLD.amount; END IF;
  IF TG_OP <> 'DELETE' THEN now_is := NEW.amount; END IF;
  IF was = now_is THEN RETURN r; END IF;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(), 'দাগ এডিট', 'buyer_dag_edits', r.id,
    concat_ws(', ', (SELECT b.name FROM public.buyers b WHERE b.id = r.buyer_id), r.date::text,
      'কম/বেশি ৳' || was || ' → ৳' || now_is));
  RETURN r;
END $function$;
REVOKE ALL ON FUNCTION public.log_buyer_dag_edit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_log_buyer_dag_edit AFTER INSERT OR UPDATE OR DELETE ON public.buyer_dag_edits
FOR EACH ROW EXECUTE FUNCTION public.log_buyer_dag_edit();
CREATE TRIGGER aa_sheet_track BEFORE INSERT OR UPDATE ON public.buyer_dag_edits
FOR EACH ROW EXECUTE FUNCTION public.sheet_track();
CREATE TRIGGER aa_sheet_track_delete AFTER DELETE ON public.buyer_dag_edits
FOR EACH ROW EXECUTE FUNCTION public.sheet_track();

CREATE OR REPLACE FUNCTION public.sheet_changes(_table text, _after bigint, _limit integer)
 RETURNS TABLE(seq bigint, row_data jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _table <> ALL (ARRAY['chalans','buyers','buyer_payments','buyer_nonrefundable','buyer_old_dues','buyer_dag_edits','advance_entries',
    'advance_day_entries','advance_cash_additions','daily_expenses','salary_staff','salary_entries','salary_attendance']) THEN
    RAISE EXCEPTION 'unknown table %', _table;
  END IF;
  RETURN QUERY EXECUTE format(
    'SELECT t.sheet_seq, to_jsonb(t) - ''sheet_seq'' - ''sheet_changed_at'' FROM public.%I t
      WHERE t.sheet_seq > $1 AND t.sheet_changed_at < clock_timestamp() - interval ''20 seconds''
      ORDER BY t.sheet_seq LIMIT $2', _table)
  USING _after, least(greatest(_limit, 1), 5000);
END $function$;

-- A দাগ edit is part of that day's charge. It can never take a day below zero (its chalan may be deleted later).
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
    UNION ALL
    SELECT o.buyer_id, o.date, o.amount FROM public.buyer_old_dues o WHERE o.date <= _until
  ), days AS (
    SELECT bid, d, sum(amt) AS amt FROM lines GROUP BY bid, d
  ), merged AS (
    SELECT bid, d, amt, 0::numeric AS p FROM days
    UNION ALL
    SELECT e.buyer_id, e.date, greatest(e.amount, -coalesce(days.amt, 0)), 0
    FROM public.buyer_dag_edits e LEFT JOIN days ON days.bid = e.buyer_id AND days.d = e.date
    WHERE e.date <= _until AND e.amount <> 0
    UNION ALL
    SELECT bp.buyer_id, bp.date, 0, bp.amount FROM public.buyer_payments bp WHERE bp.date <= _until
    UNION ALL
    SELECT n.buyer_id, n.date, -n.amount, 0 FROM public.buyer_nonrefundable n WHERE n.date <= _until AND n.amount > 0
  )
  SELECT bid, d, sum(amt), sum(p) FROM merged GROUP BY bid, d;
$function$;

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
  UPDATE public.buyer_old_dues SET buyer_id = _keep WHERE buyer_id = _drop;
  INSERT INTO public.buyer_dag_edits(buyer_id, date, amount, updated_by, updated_at)
    SELECT _keep, date, amount, updated_by, updated_at FROM public.buyer_dag_edits WHERE buyer_id = _drop
    ON CONFLICT (buyer_id, date) DO UPDATE SET amount = public.buyer_dag_edits.amount + excluded.amount, updated_at = now();
  DELETE FROM public.buyer_dag_edits WHERE buyer_id = _drop;
  INSERT INTO public.buyer_nonrefundable(date, buyer_id, amount, updated_by, updated_at)
    SELECT date, _keep, amount, updated_by, updated_at FROM public.buyer_nonrefundable WHERE buyer_id = _drop
    ON CONFLICT (date, buyer_id) DO UPDATE SET amount = public.buyer_nonrefundable.amount + excluded.amount, updated_at = now();
  DELETE FROM public.buyer_nonrefundable WHERE buyer_id = _drop;
  PERFORM public.rewrite_buyer_name(drop_name, keep_name);
  DELETE FROM public.buyers WHERE id = _drop;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id) VALUES (auth.uid(), 'পাইকার একত্র', 'buyers', _keep);
END $function$;
