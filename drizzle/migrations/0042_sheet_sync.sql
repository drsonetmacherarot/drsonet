-- One-way copy to the owner's Google Sheet (owner's request, to keep the free database small and
-- have a readable backup). Every synced row carries a global change number (sheet_seq) bumped on
-- insert/update; deletions are noted in sheet_deletions. The sync endpoint (service role only)
-- reads changes after the sheet's last number. কার্যক্রম older than 30 days moves to the sheet.
CREATE SEQUENCE IF NOT EXISTS public.sheet_seq;

CREATE TABLE IF NOT EXISTS public.sheet_deletions (
  seq bigint PRIMARY KEY DEFAULT nextval('public.sheet_seq'),
  table_name text NOT NULL,
  row_key text NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sheet_deletions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sheet_deletions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.sheet_row_key(_table text, _row jsonb)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  SELECT CASE _table WHEN 'salary_staff' THEN _row->>'slot' WHEN 'salary_attendance' THEN _row->>'date' ELSE _row->>'id' END
$function$;

CREATE OR REPLACE FUNCTION public.sheet_track()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.sheet_deletions(table_name, row_key)
    VALUES (TG_TABLE_NAME, public.sheet_row_key(TG_TABLE_NAME, to_jsonb(OLD)));
    RETURN OLD;
  END IF;
  NEW.sheet_seq := nextval('public.sheet_seq');
  NEW.sheet_changed_at := clock_timestamp();
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.sheet_track() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['chalans','buyers','buyer_payments','buyer_nonrefundable','advance_entries',
    'advance_day_entries','advance_cash_additions','daily_expenses','salary_staff','salary_entries','salary_attendance']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS sheet_seq bigint, ADD COLUMN IF NOT EXISTS sheet_changed_at timestamptz', t);
    -- Number the existing rows without running the tables' other triggers (no recalculation, no log lines).
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
    EXECUTE format('UPDATE public.%I SET sheet_seq = nextval(''public.sheet_seq''), sheet_changed_at = now() WHERE sheet_seq IS NULL', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (sheet_seq)', t || '_sheet_seq_idx', t);
    EXECUTE format('DROP TRIGGER IF EXISTS aa_sheet_track ON public.%I', t);
    EXECUTE format('CREATE TRIGGER aa_sheet_track BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sheet_track()', t);
    EXECUTE format('DROP TRIGGER IF EXISTS aa_sheet_track_delete ON public.%I', t);
    EXECUTE format('CREATE TRIGGER aa_sheet_track_delete AFTER DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sheet_track()', t);
  END LOOP;
END $$;

-- Rows of one table changed after _after (oldest first). Rows changed in the last 20 seconds wait
-- for the next run, so a change still being saved is never skipped.
CREATE OR REPLACE FUNCTION public.sheet_changes(_table text, _after bigint, _limit integer)
 RETURNS TABLE(seq bigint, row_data jsonb)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
BEGIN
  IF _table <> ALL (ARRAY['chalans','buyers','buyer_payments','buyer_nonrefundable','advance_entries',
    'advance_day_entries','advance_cash_additions','daily_expenses','salary_staff','salary_entries','salary_attendance']) THEN
    RAISE EXCEPTION 'unknown table %', _table;
  END IF;
  RETURN QUERY EXECUTE format(
    'SELECT t.sheet_seq, to_jsonb(t) - ''sheet_seq'' - ''sheet_changed_at'' FROM public.%I t
      WHERE t.sheet_seq > $1 AND t.sheet_changed_at < clock_timestamp() - interval ''20 seconds''
      ORDER BY t.sheet_seq LIMIT $2', _table)
  USING _after, least(greatest(_limit, 1), 5000);
END $function$;

CREATE OR REPLACE FUNCTION public.sheet_deleted(_after bigint, _limit integer)
 RETURNS TABLE(seq bigint, table_name text, row_key text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT d.seq, d.table_name, d.row_key FROM public.sheet_deletions d
  WHERE d.seq > _after AND d.deleted_at < clock_timestamp() - interval '20 seconds'
  ORDER BY d.seq LIMIT least(greatest(_limit, 1), 5000)
$function$;

REVOKE ALL ON FUNCTION public.sheet_changes(text, bigint, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sheet_deleted(bigint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sheet_changes(text, bigint, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.sheet_deleted(bigint, integer) TO service_role;
GRANT SELECT, DELETE ON public.sheet_deletions TO service_role;

-- কার্যক্রম must not log the sync bookkeeping columns.
CREATE OR REPLACE FUNCTION public.log_activity()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  r jsonb := coalesce(to_jsonb(NEW), to_jsonb(OLD));
  skip text[] := ARRAY['id','updated_at','updated_by','created_at','created_by','sheet_seq','sheet_changed_at'];
  changes text[] := '{}';
  money text := CASE WHEN TG_OP <> 'UPDATE' AND r ? 'amount' THEN '৳' || (r->>'amount') END;
  what text; verb text; subject text; k text;
BEGIN
  IF TG_TABLE_NAME = 'chalans' THEN
    -- Charges are recomputed from the inputs; log the inputs and the পাকা দাম only.
    skip := skip || ARRAY['association','tax','labor','commission','weight','gross','expenses'];
  END IF;
  IF TG_OP = 'UPDATE' THEN
    FOR k IN SELECT jsonb_object_keys(n) ORDER BY 1 LOOP
      CONTINUE WHEN k = ANY(skip) OR (n->k) IS NOT DISTINCT FROM (o->k);
      changes := changes || CASE WHEN k = 'items' THEN 'মাছের তালিকা বদলেছে'
        ELSE public.activity_label(k) || ': ' || coalesce(o->>k, '—') || ' → ' || coalesce(n->>k, '—') END;
    END LOOP;
    IF cardinality(changes) = 0 THEN RETURN NEW; END IF;
  END IF;

  what := CASE TG_TABLE_NAME
    WHEN 'chalans' THEN 'চালান' WHEN 'buyers' THEN 'পাইকার' WHEN 'buyer_payments' THEN 'জমা'
    WHEN 'buyer_nonrefundable' THEN 'দাগ অফেরতযোগ্য' WHEN 'advance_entries' THEN 'বিক্রেতাদের হিসাব'
    WHEN 'advance_day_entries' THEN 'পুরো দিনের হিসাব' WHEN 'advance_cash_additions' THEN 'নতুন হাতে ক্যাশ'
    WHEN 'daily_expenses' THEN 'আয় ব্যয়' WHEN 'salary_staff' THEN 'কর্মচারীর নাম'
    WHEN 'salary_entries' THEN 'বেতন' WHEN 'salary_attendance' THEN 'অ্যাটেনডেন্স'
    ELSE TG_TABLE_NAME END;
  verb := CASE TG_OP WHEN 'INSERT' THEN 'যোগ' WHEN 'UPDATE' THEN 'সম্পাদনা' ELSE 'মুছে ফেলা' END;
  IF TG_TABLE_NAME = 'chalans' AND TG_OP = 'UPDATE'
     AND coalesce((n->>'deleted')::boolean, false) AND NOT coalesce((o->>'deleted')::boolean, false) THEN
    verb := 'মুছে ফেলা';
  ELSIF TG_TABLE_NAME = 'chalans' AND TG_OP = 'UPDATE'
     AND coalesce((o->>'deleted')::boolean, false) AND NOT coalesce((n->>'deleted')::boolean, false) THEN
    verb := 'ফেরত';
  END IF;

  subject := CASE TG_TABLE_NAME
    WHEN 'chalans' THEN concat_ws(', ', 'নং ' || coalesce(r->>'number', '—'), r->>'date', r->>'supplier_name')
    WHEN 'buyers' THEN r->>'name'
    WHEN 'buyer_payments' THEN concat_ws(', ', (SELECT b.name FROM public.buyers b WHERE b.id = (r->>'buyer_id')::uuid), r->>'date', money)
    WHEN 'buyer_nonrefundable' THEN concat_ws(', ', (SELECT b.name FROM public.buyers b WHERE b.id = (r->>'buyer_id')::uuid), r->>'date', money)
    WHEN 'advance_entries' THEN concat_ws(', ', r->>'date', public.activity_label(r->>'field'), nullif(r->>'party', ''), money)
    WHEN 'advance_day_entries' THEN concat_ws(', ', r->>'date', public.activity_label(r->>'field'), money)
    WHEN 'daily_expenses' THEN concat_ws(', ', r->>'date', public.activity_label(r->>'field'), money)
    WHEN 'advance_cash_additions' THEN concat_ws(', ', r->>'date', money)
    WHEN 'salary_staff' THEN 'কর্মচারী ' || (r->>'slot')
    WHEN 'salary_entries' THEN concat_ws(', ', r->>'date',
      coalesce((SELECT nullif(s.name, '') FROM public.salary_staff s WHERE s.slot = (r->>'slot')::int), 'কর্মচারী ' || (r->>'slot')), money)
    WHEN 'salary_attendance' THEN r->>'date'
  END;

  INSERT INTO public.activity_log(user_id, action, table_name, record_id, details)
  VALUES (auth.uid(), what || ' ' || verb, TG_TABLE_NAME,
          CASE WHEN r->>'id' ~ '^[0-9a-f-]{36}$' THEN (r->>'id')::uuid END,
          nullif(concat_ws(' — ', nullif(subject, ''), nullif(array_to_string(changes, '; '), '')), ''));
  RETURN coalesce(NEW, OLD);
END $function$;
