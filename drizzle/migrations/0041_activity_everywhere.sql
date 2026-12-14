-- কার্যক্রম: every add, edit and delete of business data is logged with who, when and what
-- changed (old → new). Account changes keep their existing log lines from the server.
ALTER TABLE public.activity_log ADD COLUMN IF NOT EXISTS details text;
CREATE INDEX IF NOT EXISTS activity_log_user_created_idx ON public.activity_log (user_id, created_at DESC);

-- Bengali name of a column or of a ম্যানাজার / আয় ব্যয় field key ("advance_paid:<id>" → অগ্রিম প্রদান).
CREATE OR REPLACE FUNCTION public.activity_label(_key text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE split_part(_key, ':', 1)
    WHEN 'amount' THEN 'টাকা' WHEN 'date' THEN 'তারিখ' WHEN 'name' THEN 'নাম'
    WHEN 'number' THEN 'চালান নং' WHEN 'supplier_name' THEN 'বিক্রেতা' WHEN 'address' THEN 'ঠিকানা'
    WHEN 'phone' THEN 'ফোন' WHEN 'commission_rate' THEN 'আড়ৎ হার' WHEN 'tax_override' THEN 'খাজনা'
    WHEN 'labor_override' THEN 'কুলি' WHEN 'net' THEN 'পাকা দাম' WHEN 'deleted' THEN 'মুছে ফেলা'
    WHEN 'party' THEN 'নাম' WHEN 'present' THEN 'উপস্থিত' WHEN 'note' THEN 'নোট'
    WHEN 'active' THEN 'সক্রিয়' WHEN 'field' THEN 'ঘর' WHEN 'slot' THEN 'কর্মচারী'
    WHEN 'buyer_id' THEN 'পাইকার' WHEN 'chalan_id' THEN 'চালান'
    WHEN 'advance_paid' THEN 'অগ্রিম প্রদান' WHEN 'advance_collect' THEN 'অগ্রিম আদায়'
    WHEN 'advance' THEN 'অগ্রিম' WHEN 'boxys' THEN 'বক্সিস' WHEN 'breakfast' THEN 'নাস্তা'
    WHEN 'association' THEN 'সমিতি' WHEN 'tax' THEN 'খাজনা' WHEN 'labor' THEN 'কুলি'
    WHEN 'cashback' THEN 'ক্যাশব্যাক' WHEN 'grameen' THEN 'গ্রামীণ' WHEN 'link' THEN 'লিংক'
    WHEN 'oil' THEN 'তেল' WHEN 'donation' THEN 'দান' WHEN 'nonrefundable' THEN 'অফেরতযোগ্য'
    WHEN 'rent' THEN 'Rent' WHEN 'ebill' THEN 'E-BILL' WHEN 'opening_cash' THEN 'আজকের হাতে ক্যাস'
    WHEN 'cash_sales' THEN 'আজকের নগদ বিক্রি' WHEN 'old_collect' THEN 'পুর্বের জের আদায়'
    WHEN 'debt_payment' THEN 'ধার পরিশোধ' WHEN 'purchase' THEN 'আজকের ক্রয় মূল্য'
    WHEN 'misc' THEN 'আজকের বিবিধ' WHEN 'extra_1' THEN 'হাতে ক্যাশের অতিরিক্ত ১'
    WHEN 'extra_2' THEN 'হাতে ক্যাশের অতিরিক্ত ২' WHEN 'surplus' THEN 'উদ্বৃত্ত' WHEN 'water' THEN 'পানি'
    WHEN 'total_due' THEN 'মোট বাকি' WHEN 'extra' THEN 'সুট' WHEN 'salary' THEN 'বেতন'
    WHEN 'ap' THEN 'A.P' WHEN 'app' THEN 'A.P.P' WHEN 'van' THEN 'ভ্যান' WHEN 'cb' THEN 'C/B'
    WHEN 'offer' THEN 'অফের' WHEN 'rp' THEN 'R.P' WHEN 'rpp' THEN 'R.P.P'
    ELSE _key END
$function$;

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
  skip text[] := ARRAY['id','updated_at','updated_by','created_at','created_by'];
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

REVOKE ALL ON FUNCTION public.log_activity() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS buyer_payments_log ON public.buyer_payments;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['chalans','buyers','buyer_payments','buyer_nonrefundable','advance_entries',
    'advance_day_entries','advance_cash_additions','daily_expenses','salary_staff','salary_entries','salary_attendance']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS zz_log_activity ON public.%I', t);
    EXECUTE format('CREATE TRIGGER zz_log_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_activity()', t);
  END LOOP;
END $$;

-- The admin-only delete guard no longer writes its own line; log_activity records it.
CREATE OR REPLACE FUNCTION public.guard_chalan_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.deleted IS DISTINCT FROM OLD.deleted THEN
    IF NOT (public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'admin')) THEN
      RAISE EXCEPTION 'Only admin can delete chalans';
    END IF;
  END IF;
  RETURN NEW;
END $function$;
