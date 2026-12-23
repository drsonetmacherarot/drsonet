-- দাগ পুরাতন দাগ typed by hand: an old due (from before the app, or missed on a chalan) for a buyer on
-- a past date. It counts like that day's chalan sales: দাগ পুরাতন columns, মোট, অবশিষ্ট, the খতিয়ান
-- and the Google Sheet all include it. Edit/add: দাগ create or edit permission; delete: owner only.
CREATE TABLE public.buyer_old_dues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_id uuid NOT NULL REFERENCES public.buyers(id) ON DELETE CASCADE,
  date date NOT NULL,
  amount numeric NOT NULL CHECK (amount > 0 AND amount <= 100000000),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  sheet_seq bigint,
  sheet_changed_at timestamptz
);
CREATE INDEX buyer_old_dues_buyer_idx ON public.buyer_old_dues (buyer_id, date);
CREATE INDEX buyer_old_dues_sheet_seq_idx ON public.buyer_old_dues (sheet_seq);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_old_dues TO authenticated;
GRANT ALL ON public.buyer_old_dues TO service_role;
ALTER TABLE public.buyer_old_dues ENABLE ROW LEVEL SECURITY;
CREATE POLICY buyer_old_dues_read ON public.buyer_old_dues FOR SELECT TO authenticated
  USING ((select public.has_module_permission('dues','view')) OR (select public.has_module_permission('buyers','view')));
CREATE POLICY buyer_old_dues_create ON public.buyer_old_dues FOR INSERT TO authenticated
  WITH CHECK (((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit')))
    AND created_by = (select auth.uid()));
CREATE POLICY buyer_old_dues_edit ON public.buyer_old_dues FOR UPDATE TO authenticated
  USING ((select public.has_module_permission('dues','edit')))
  WITH CHECK ((select public.has_module_permission('dues','edit')));
CREATE POLICY buyer_old_dues_delete ON public.buyer_old_dues FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- কার্যক্রম: "পুরাতন দাগ যোগ / সম্পাদনা / মুছে ফেলা — <পাইকার>, <তারিখ>, ৳<টাকা>".
CREATE OR REPLACE FUNCTION public.log_buyer_old_due()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE r public.buyer_old_dues := coalesce(NEW, OLD);
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.amount = OLD.amount AND NEW.date = OLD.date AND NEW.note = OLD.note THEN RETURN NEW; END IF;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(),
    'পুরাতন দাগ ' || CASE TG_OP WHEN 'INSERT' THEN 'যোগ' WHEN 'UPDATE' THEN 'সম্পাদনা' ELSE 'মুছে ফেলা' END,
    'buyer_old_dues', r.id,
    concat_ws(', ', (SELECT b.name FROM public.buyers b WHERE b.id = r.buyer_id), r.date::text,
      CASE WHEN TG_OP = 'UPDATE' AND NEW.amount <> OLD.amount THEN '৳' || OLD.amount || ' → ৳' || NEW.amount ELSE '৳' || r.amount END,
      nullif(r.note, '')));
  RETURN coalesce(NEW, OLD);
END $function$;
REVOKE ALL ON FUNCTION public.log_buyer_old_due() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER zz_log_buyer_old_due AFTER INSERT OR UPDATE OR DELETE ON public.buyer_old_dues
FOR EACH ROW EXECUTE FUNCTION public.log_buyer_old_due();
CREATE TRIGGER aa_sheet_track BEFORE INSERT OR UPDATE ON public.buyer_old_dues
FOR EACH ROW EXECUTE FUNCTION public.sheet_track();
CREATE TRIGGER aa_sheet_track_delete AFTER DELETE ON public.buyer_old_dues
FOR EACH ROW EXECUTE FUNCTION public.sheet_track();

-- Google Sheet: the new table is one of the synced ones.
CREATE OR REPLACE FUNCTION public.sheet_changes(_table text, _after bigint, _limit integer)
 RETURNS TABLE(seq bigint, row_data jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _table <> ALL (ARRAY['chalans','buyers','buyer_payments','buyer_nonrefundable','buyer_old_dues','advance_entries',
    'advance_day_entries','advance_cash_additions','daily_expenses','salary_staff','salary_entries','salary_attendance']) THEN
    RAISE EXCEPTION 'unknown table %', _table;
  END IF;
  RETURN QUERY EXECUTE format(
    'SELECT t.sheet_seq, to_jsonb(t) - ''sheet_seq'' - ''sheet_changed_at'' FROM public.%I t
      WHERE t.sheet_seq > $1 AND t.sheet_changed_at < clock_timestamp() - interval ''20 seconds''
      ORDER BY t.sheet_seq LIMIT $2', _table)
  USING _after, least(greatest(_limit, 1), 5000);
END $function$;

-- দাগ: hand-typed old dues count as charges on their date.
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
    SELECT o.buyer_id, o.date, o.amount, 0 FROM public.buyer_old_dues o WHERE o.date <= _until
    UNION ALL
    SELECT bp.buyer_id, bp.date, 0, bp.amount FROM public.buyer_payments bp WHERE bp.date <= _until
    UNION ALL
    SELECT n.buyer_id, n.date, -n.amount, 0 FROM public.buyer_nonrefundable n WHERE n.date <= _until AND n.amount > 0
  )
  SELECT bid, d, sum(amt), sum(p) FROM merged GROUP BY bid, d;
$function$;

-- Merging buyers carries the hand-typed old dues along too.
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
  INSERT INTO public.buyer_nonrefundable(date, buyer_id, amount, updated_by, updated_at)
    SELECT date, _keep, amount, updated_by, updated_at FROM public.buyer_nonrefundable WHERE buyer_id = _drop
    ON CONFLICT (date, buyer_id) DO UPDATE SET amount = public.buyer_nonrefundable.amount + excluded.amount, updated_at = now();
  DELETE FROM public.buyer_nonrefundable WHERE buyer_id = _drop;
  PERFORM public.rewrite_buyer_name(drop_name, keep_name);
  DELETE FROM public.buyers WHERE id = _drop;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id) VALUES (auth.uid(), 'পাইকার একত্র', 'buyers', _keep);
END $function$;
