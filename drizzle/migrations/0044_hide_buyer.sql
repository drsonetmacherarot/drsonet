-- দাগ: the owner can delete (hide) a buyer. Nothing is removed: the buyer's chalans, জমা and
-- অফেরতযোগ্য stay, so আয় ব্যয় and every total stay as they were; the buyer just no longer shows on
-- the দাগ page, the পাইকার list or a profile page. Only the owner can hide (or bring back) a buyer.
ALTER TABLE public.buyers ADD COLUMN IF NOT EXISTS hidden_at timestamptz, ADD COLUMN IF NOT EXISTS hidden_by uuid REFERENCES public.profiles(id);

CREATE OR REPLACE FUNCTION public.guard_buyer_hidden()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.hidden_at IS NOT NULL)
     OR (TG_OP = 'UPDATE' AND (NEW.hidden_at IS DISTINCT FROM OLD.hidden_at OR NEW.hidden_by IS DISTINCT FROM OLD.hidden_by)) THEN
    -- A new chalan for a deleted buyer brings the buyer back (create_chalan_buyers sets the flag).
    IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin')
       AND NOT (TG_OP = 'UPDATE' AND NEW.hidden_at IS NULL AND NEW.hidden_by IS NULL
                AND current_setting('app.unhide_buyer', true) = 'on') THEN
      RAISE EXCEPTION 'Only the owner can delete a buyer';
    END IF;
  END IF;
  RETURN NEW;
END $function$;
DROP TRIGGER IF EXISTS buyers_guard_hidden ON public.buyers;
CREATE TRIGGER buyers_guard_hidden BEFORE INSERT OR UPDATE ON public.buyers
FOR EACH ROW EXECUTE FUNCTION public.guard_buyer_hidden();

CREATE OR REPLACE FUNCTION public.hide_buyer(_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the owner can delete a buyer'; END IF;
  UPDATE public.buyers SET hidden_at = now(), hidden_by = auth.uid() WHERE id = _id AND hidden_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Buyer not found'; END IF;
END $function$;
REVOKE ALL ON FUNCTION public.hide_buyer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_buyer(uuid) TO authenticated;

-- A deleted buyer who is named again on a chalan (a new chalan, or a new line in one) shows again,
-- so that sale is never hidden. Editing an old chalan that already named the buyer changes nothing.
CREATE OR REPLACE FUNCTION public.create_chalan_buyers() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.buyers(name, created_by)
  SELECT DISTINCT ON (public.normalize_buyer_name(i->>'buyer')) regexp_replace(btrim(i->>'buyer'), '\s+', ' ', 'g'), NEW.created_by
  FROM jsonb_array_elements(NEW.items) i
  WHERE btrim(coalesce(i->>'buyer','')) <> ''
    AND NOT EXISTS (SELECT 1 FROM public.buyers b WHERE public.normalize_buyer_name(b.name) = public.normalize_buyer_name(i->>'buyer'))
  ON CONFLICT DO NOTHING;
  IF NOT NEW.deleted AND EXISTS (SELECT 1 FROM public.buyers WHERE hidden_at IS NOT NULL) THEN
    PERFORM set_config('app.unhide_buyer', 'on', true);
    UPDATE public.buyers b SET hidden_at = NULL, hidden_by = NULL
    WHERE b.hidden_at IS NOT NULL
      AND public.normalize_buyer_name(b.name) IN (
        SELECT public.normalize_buyer_name(i->>'buyer') FROM jsonb_array_elements(NEW.items) i
        EXCEPT
        SELECT public.normalize_buyer_name(i->>'buyer')
        FROM jsonb_array_elements(CASE WHEN TG_OP = 'UPDATE' THEN OLD.items ELSE '[]'::jsonb END) i);
    PERFORM set_config('app.unhide_buyer', 'off', true);
  END IF;
  RETURN NULL;
END $$;

-- কার্যক্রম: "পাইকার মুছে ফেলা" for a hidden buyer.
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
  skip text[] := ARRAY['id','updated_at','updated_by','created_at','created_by','sheet_seq','sheet_changed_at','hidden_at','hidden_by'];
  hidden boolean := TG_TABLE_NAME = 'buyers' AND TG_OP = 'UPDATE' AND (n->>'hidden_at') IS DISTINCT FROM (o->>'hidden_at');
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
    IF cardinality(changes) = 0 AND NOT hidden THEN RETURN NEW; END IF;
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
  ELSIF hidden THEN
    verb := CASE WHEN (n->>'hidden_at') IS NULL THEN 'ফেরত' ELSE 'মুছে ফেলা' END;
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
