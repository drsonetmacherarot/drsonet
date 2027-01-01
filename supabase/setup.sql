-- ধ্রুবতারা / drsonet: নতুন Supabase প্রজেক্টের সম্পূর্ণ ডাটাবেস সেটআপ
-- Supabase Dashboard → SQL Editor → New query তে পুরোটা পেস্ট করে একবার Run করুন।
-- (drizzle/migrations/ এর 0000–0026 সব মাইগ্রেশন ক্রমানুসারে একত্র করা)

-- ===== 0000_private_accounts_and_permissions =====
CREATE TYPE public.app_role AS ENUM ('admin','staff');
CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, name text NOT NULL CHECK(length(name) BETWEEN 2 AND 100), phone text NOT NULL UNIQUE CHECK(phone ~ '^01[3-9][0-9]{8}$'), active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id,role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.user_permissions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, module text NOT NULL CHECK(module IN ('chalans','dues','buyers','supplier-invoices','suppliers','expenses','advances')), can_view boolean NOT NULL DEFAULT false, can_create boolean NOT NULL DEFAULT false, can_edit boolean NOT NULL DEFAULT false, can_delete boolean NOT NULL DEFAULT false, UNIQUE(user_id,module));
GRANT SELECT ON public.user_permissions TO authenticated; GRANT ALL ON public.user_permissions TO service_role;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.activity_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES public.profiles(id), action text NOT NULL, table_name text NOT NULL, record_id uuid, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.activity_log TO authenticated; GRANT ALL ON public.activity_log TO service_role;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.bootstrap_state (id boolean PRIMARY KEY DEFAULT true CHECK(id), claimed boolean NOT NULL DEFAULT false, completed boolean NOT NULL DEFAULT false);
GRANT ALL ON public.bootstrap_state TO service_role;
ALTER TABLE public.bootstrap_state ENABLE ROW LEVEL SECURITY;
INSERT INTO public.bootstrap_state(id) VALUES(true);
CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=_user_id AND active); $$;
REVOKE EXECUTE ON FUNCTION public.is_active_user(uuid) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.is_active_user(uuid) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid,_role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_active_user(_user_id) AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role); $$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE POLICY profiles_read ON public.profiles FOR SELECT TO authenticated USING(public.is_active_user(auth.uid()) AND (id=auth.uid() OR public.has_role(auth.uid(),'admin')));
CREATE POLICY roles_read ON public.user_roles FOR SELECT TO authenticated USING(public.is_active_user(auth.uid()) AND (user_id=auth.uid() OR public.has_role(auth.uid(),'admin')));
CREATE POLICY permissions_read ON public.user_permissions FOR SELECT TO authenticated USING(public.is_active_user(auth.uid()) AND (user_id=auth.uid() OR public.has_role(auth.uid(),'admin')));
CREATE POLICY activity_admin_read ON public.activity_log FOR SELECT TO authenticated USING(public.has_role(auth.uid(),'admin'));
CREATE OR REPLACE FUNCTION public.has_module_permission(_module text,_action text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_active_user(auth.uid()) AND (public.has_role(auth.uid(),'admin') OR (_action <> 'delete' AND EXISTS(SELECT 1 FROM public.user_permissions WHERE user_id=auth.uid() AND module=_module AND CASE _action WHEN 'view' THEN can_view WHEN 'create' THEN can_create WHEN 'edit' THEN can_edit ELSE false END))); $$;
REVOKE EXECUTE ON FUNCTION public.has_module_permission(text,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.has_module_permission(text,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.claim_bootstrap() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN UPDATE public.bootstrap_state SET claimed=true WHERE id=true AND NOT claimed AND NOT completed AND NOT EXISTS(SELECT 1 FROM public.user_roles WHERE role='admin'); RETURN FOUND; END; $$;
REVOKE EXECUTE ON FUNCTION public.claim_bootstrap() FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.claim_bootstrap() TO service_role;
CREATE INDEX activity_log_created_idx ON public.activity_log(created_at DESC);
CREATE OR REPLACE FUNCTION public.create_profile_on_signup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN INSERT INTO public.profiles(id,name,phone) VALUES(NEW.id,NEW.raw_user_meta_data->>'name',NEW.raw_user_meta_data->>'phone'); RETURN NEW; END; $$;
CREATE TRIGGER aarat_create_profile AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_profile_on_signup();

-- ===== 0001_working_chalans =====
CREATE TABLE public.chalans (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number integer NOT NULL UNIQUE CHECK (number > 0),
 date date NOT NULL,
 supplier_name text NOT NULL CHECK (length(trim(supplier_name)) BETWEEN 1 AND 100),
 address text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '',
 items jsonb NOT NULL CHECK (jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 100),
 association numeric NOT NULL DEFAULT 0 CHECK(association>=0), tax numeric NOT NULL DEFAULT 0 CHECK(tax>=0), labor numeric NOT NULL DEFAULT 0 CHECK(labor>=0), commission numeric NOT NULL DEFAULT 0 CHECK(commission>=0), extra numeric NOT NULL DEFAULT 0 CHECK(extra>=0), advance numeric NOT NULL DEFAULT 0 CHECK(advance>=0),
 weight numeric NOT NULL DEFAULT 0, gross numeric NOT NULL DEFAULT 0, expenses numeric NOT NULL DEFAULT 0, net numeric NOT NULL DEFAULT 0,
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id), deleted boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT,INSERT,UPDATE ON public.chalans TO authenticated;
GRANT ALL ON public.chalans TO service_role;
ALTER TABLE public.chalans ENABLE ROW LEVEL SECURITY;
CREATE POLICY chalans_read ON public.chalans FOR SELECT TO authenticated USING (public.has_module_permission('chalans','view'));
CREATE POLICY chalans_create ON public.chalans FOR INSERT TO authenticated WITH CHECK (public.has_module_permission('chalans','create') AND created_by=auth.uid() AND NOT deleted);
CREATE POLICY chalans_edit ON public.chalans FOR UPDATE TO authenticated USING(public.has_module_permission('chalans','edit') OR public.has_role(auth.uid(),'admin')) WITH CHECK(public.has_module_permission('chalans','edit') OR public.has_role(auth.uid(),'admin'));
CREATE FUNCTION public.validate_chalan() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND current_user <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  PERFORM pg_advisory_xact_lock(5401001);
  IF NEW.number IS NULL THEN SELECT coalesce(max(number)+1,5401) INTO NEW.number FROM public.chalans; END IF;
 END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'buyer')),0)=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt; NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra; NEW.net:=NEW.gross-NEW.expenses-NEW.advance; NEW.updated_at:=now();
 RETURN NEW;
END; $$;
CREATE TRIGGER validate_chalan BEFORE INSERT OR UPDATE ON public.chalans FOR EACH ROW EXECUTE FUNCTION public.validate_chalan();

-- ===== 0002_chalan_auto_number_access =====
ALTER TABLE public.chalans ALTER COLUMN number SET DEFAULT NULL;
CREATE OR REPLACE FUNCTION public.validate_chalan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  PERFORM pg_advisory_xact_lock(5401001);
  IF NEW.number IS NULL THEN SELECT coalesce(max(number)+1,5401) INTO NEW.number FROM public.chalans; END IF;
 END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'buyer')),0)=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt; NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra; NEW.net:=NEW.gross-NEW.expenses-NEW.advance; NEW.updated_at:=now();
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.validate_chalan() FROM PUBLIC,anon,authenticated;

-- ===== 0003_chalan_number_default =====
CREATE FUNCTION public.next_chalan_number() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE result integer; BEGIN IF NOT public.has_module_permission('chalans','create') AND coalesce(auth.role(),'') <> 'service_role' THEN RAISE EXCEPTION 'Permission denied'; END IF; PERFORM pg_advisory_xact_lock(5401001); SELECT coalesce(max(number)+1,5401) INTO result FROM public.chalans; RETURN result; END; $$;
REVOKE ALL ON FUNCTION public.next_chalan_number() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.next_chalan_number() TO authenticated,service_role;
ALTER TABLE public.chalans ALTER COLUMN number SET DEFAULT public.next_chalan_number();

-- ===== 0004_create_buyer_ledger_directory =====
CREATE TABLE public.buyers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 300),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 30),
  active boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyers TO authenticated;
GRANT ALL ON public.buyers TO service_role;
ALTER TABLE public.buyers ENABLE ROW LEVEL SECURITY;
CREATE POLICY buyers_read ON public.buyers FOR SELECT TO authenticated
  USING (public.has_module_permission('buyers', 'view'));
CREATE POLICY buyers_create ON public.buyers FOR INSERT TO authenticated
  WITH CHECK (public.has_module_permission('buyers', 'create') AND created_by = auth.uid() AND active);
CREATE POLICY buyers_edit ON public.buyers FOR UPDATE TO authenticated
  USING (public.has_module_permission('buyers', 'edit'))
  WITH CHECK (public.has_module_permission('buyers', 'edit'));
CREATE POLICY buyers_delete ON public.buyers FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE UNIQUE INDEX buyers_name_unique ON public.buyers (lower(trim(name)));
CREATE INDEX buyers_created_at_index ON public.buyers (created_at DESC);
CREATE FUNCTION public.validate_buyer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.name := trim(NEW.name);
  NEW.address := trim(NEW.address);
  NEW.phone := trim(NEW.phone);
  NEW.updated_at := now();
  IF TG_OP = 'UPDATE' AND current_user <> 'service_role' AND NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Creator cannot change';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER validate_buyer BEFORE INSERT OR UPDATE ON public.buyers
  FOR EACH ROW EXECUTE FUNCTION public.validate_buyer();

-- ===== 0005_chalan_print_numbering_fixed_charges =====
ALTER TABLE public.chalans ADD COLUMN commission_rate numeric NOT NULL DEFAULT 4;
ALTER TABLE public.chalans ALTER COLUMN number DROP DEFAULT;
ALTER TABLE public.chalans ALTER COLUMN number DROP NOT NULL;
COMMENT ON COLUMN public.chalans.extra IS 'DEPRECATED: always 0';
COMMENT ON COLUMN public.chalans.advance IS 'DEPRECATED: always 0';

CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'buyer')),0)=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=floor(NEW.weight/40*20);
 NEW.labor:=floor(NEW.weight/40*20);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.extra:=0; NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission; NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.assign_chalan_number(_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE result integer;
BEGIN
 IF NOT public.has_module_permission('chalans','view') THEN RAISE EXCEPTION 'Permission denied'; END IF;
 PERFORM pg_advisory_xact_lock(5401001);
 SELECT number INTO result FROM public.chalans WHERE id=_id AND NOT deleted;
 IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
 IF result IS NOT NULL THEN RETURN result; END IF;
 SELECT coalesce(max(number)+1,5401) INTO result FROM public.chalans;
 PERFORM set_config('aarat.assign_number','on',true);
 UPDATE public.chalans SET number=result WHERE id=_id;
 PERFORM set_config('aarat.assign_number','off',true);
 RETURN result;
END; $function$;
REVOKE EXECUTE ON FUNCTION public.assign_chalan_number(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.assign_chalan_number(uuid) TO authenticated, service_role;

-- ===== 0006_daily_chalan_numbering =====
ALTER TABLE public.chalans DROP CONSTRAINT IF EXISTS chalans_number_key;
CREATE UNIQUE INDEX IF NOT EXISTS chalans_date_number_key ON public.chalans(date, number) WHERE number IS NOT NULL;
CREATE OR REPLACE FUNCTION public.assign_chalan_number(_id uuid)
 RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$ DECLARE result integer; d date;
BEGIN
 IF NOT public.has_module_permission('chalans','view') THEN RAISE EXCEPTION 'Permission denied'; END IF;
 PERFORM pg_advisory_xact_lock(5401001);
 SELECT number, date INTO result, d FROM public.chalans WHERE id=_id AND NOT deleted;
 IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
 IF result IS NOT NULL THEN RETURN result; END IF;
 SELECT coalesce(max(number)+1,1) INTO result FROM public.chalans WHERE date=d AND number <= 10000;
 IF result > 10000 THEN RAISE EXCEPTION 'Daily chalan limit reached'; END IF;
 PERFORM set_config('aarat.assign_number','on',true);
 UPDATE public.chalans SET number=result WHERE id=_id;
 PERFORM set_config('aarat.assign_number','off',true);
 RETURN result;
END; $function$;
REVOKE EXECUTE ON FUNCTION public.assign_chalan_number(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.assign_chalan_number(uuid) TO authenticated, service_role;

-- ===== 0007_chalan_manual_suit_charge =====
CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 IF NEW.extra IS NULL OR NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'buyer')),0)=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=floor(NEW.weight/40*20);
 NEW.labor:=floor(NEW.weight/40*20);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.extra:=floor(NEW.extra); NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra; NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END; $function$;
COMMENT ON COLUMN public.chalans.extra IS 'Manual সুট charge, included in expenses';

-- ===== 0008_dag_from_chalans =====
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

-- ===== 0009_admin_chalan_delete =====
CREATE OR REPLACE FUNCTION public.guard_chalan_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.deleted IS DISTINCT FROM OLD.deleted THEN
    IF NOT (public.is_active_user(auth.uid()) AND public.has_role(auth.uid(),'admin')) THEN
      RAISE EXCEPTION 'Only admin can delete chalans';
    END IF;
    INSERT INTO public.activity_log(user_id, action, table_name, record_id)
    VALUES (auth.uid(), CASE WHEN NEW.deleted THEN 'চালান মুছে ফেলা' ELSE 'চালান ফেরত' END, 'chalans', NEW.id);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER chalans_guard_delete BEFORE UPDATE OF deleted ON public.chalans
FOR EACH ROW EXECUTE FUNCTION public.guard_chalan_delete();

-- ===== 0010_daily_manual_expenses =====
CREATE TABLE public.daily_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  field text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  updated_by uuid DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_expenses TO authenticated;
GRANT ALL ON public.daily_expenses TO service_role;
ALTER TABLE public.daily_expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY expenses_read ON public.daily_expenses FOR SELECT TO authenticated USING (public.has_module_permission('expenses','view'));
CREATE POLICY expenses_create ON public.daily_expenses FOR INSERT TO authenticated WITH CHECK (public.has_module_permission('expenses','create') OR public.has_module_permission('expenses','edit'));
CREATE POLICY expenses_edit ON public.daily_expenses FOR UPDATE TO authenticated USING (public.has_module_permission('expenses','edit')) WITH CHECK (public.has_module_permission('expenses','edit'));
CREATE POLICY expenses_delete ON public.daily_expenses FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- ===== 0011_remove_suit_allow_blank_chalan_buyer =====
CREATE OR REPLACE FUNCTION public.validate_chalan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=floor(NEW.weight/40*20);
 NEW.labor:=floor(NEW.weight/40*20);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.extra:=0; NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission; NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END; $function$;

UPDATE public.chalans SET extra = 0 WHERE extra <> 0;

-- ===== 0012_round_tax_labor_up_to_ten =====
CREATE OR REPLACE FUNCTION public.validate_chalan()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=ceil(round(NEW.weight/40*20, 8)/10)*10;
 NEW.labor:=NEW.tax;
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.extra:=0; NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission; NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END; $function$;
UPDATE public.chalans SET updated_at = now() WHERE deleted = false;

-- ===== 0013_staff_access_and_manual_chalan_suit =====
UPDATE public.user_permissions AS up
SET can_view = true, can_create = true, can_edit = true
FROM public.user_roles AS ur
WHERE ur.user_id = up.user_id
  AND ur.role = 'staff'
  AND up.module IN ('dues', 'buyers', 'chalans', 'supplier-invoices', 'suppliers');

CREATE OR REPLACE FUNCTION public.validate_chalan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.extra := coalesce(NEW.extra, 0);
 IF NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=ceil(round(NEW.weight/40*20, 8)/10)*10;
 NEW.labor:=NEW.tax;
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra;
 NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END;
$function$;

-- ===== 0014_editable_chalan_tax_labor =====
ALTER TABLE public.chalans ADD COLUMN tax_override numeric DEFAULT NULL, ADD COLUMN labor_override numeric DEFAULT NULL;
ALTER TABLE public.chalans ADD CONSTRAINT chalan_tax_override_valid CHECK (tax_override IS NULL OR (tax_override >= 0 AND tax_override <= 100000000)), ADD CONSTRAINT chalan_labor_override_valid CHECK (labor_override IS NULL OR (labor_override >= 0 AND labor_override <= 100000000));
CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' THEN NEW.number := OLD.number;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.extra := coalesce(NEW.extra, 0);
 IF NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=coalesce(NEW.tax_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.labor:=coalesce(NEW.labor_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra;
 NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END;
$function$;

-- ===== 0015_supplier_advance_entries =====
CREATE TABLE public.advance_entries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 date date NOT NULL,
 supplier text NOT NULL,
 field text NOT NULL,
 amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
 updated_by uuid,
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (date, supplier, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advance_entries TO authenticated;
GRANT ALL ON public.advance_entries TO service_role;
ALTER TABLE public.advance_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING (public.has_module_permission('expenses','view'));
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK (public.has_module_permission('expenses','create') OR public.has_module_permission('expenses','edit'));
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING (public.has_module_permission('expenses','edit')) WITH CHECK (public.has_module_permission('expenses','edit'));
CREATE POLICY advance_delete ON public.advance_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(),'admin'));

-- ===== 0016_advance_open_to_staff =====
DROP POLICY advance_read ON public.advance_entries;
DROP POLICY advance_create ON public.advance_entries;
DROP POLICY advance_edit ON public.advance_entries;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));

-- ===== 0017_advance_daily_closing_accounts =====
CREATE TABLE public.advance_day_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  field text NOT NULL CHECK (field IN ('opening_cash', 'cash_sales', 'old_collect', 'advance_collect', 'debt_payment', 'purchase', 'misc', 'extra_1', 'extra_2', 'total_due')),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, field)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.advance_day_entries TO authenticated;
GRANT ALL ON public.advance_day_entries TO service_role;
ALTER TABLE public.advance_day_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY advance_day_read ON public.advance_day_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_create ON public.advance_day_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_edit ON public.advance_day_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY advance_day_delete ON public.advance_day_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- ===== 0018_optimize_advance_day_delete_policy =====
DROP POLICY advance_day_delete ON public.advance_day_entries;
CREATE POLICY advance_day_delete ON public.advance_day_entries FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- ===== 0019_owner_dashboard_totals =====
CREATE OR REPLACE FUNCTION public.owner_dashboard_summary()
RETURNS TABLE(
  total_weight numeric,
  chalan_count bigint,
  total_income numeric,
  chalan_expenses numeric,
  today_income numeric,
  today_chalan_expenses numeric,
  manual_expenses numeric,
  today_manual_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH c AS (
    SELECT
      coalesce(sum(weight), 0)::numeric AS weight,
      count(*)::bigint AS count,
      coalesce(sum(gross), 0)::numeric AS income,
      coalesce(sum(expenses), 0)::numeric AS expenses,
      coalesce(sum(gross) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income,
      coalesce(sum(expenses) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.chalans
    WHERE NOT deleted
  ), m AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.daily_expenses
  )
  SELECT
    c.weight,
    c.count,
    c.income,
    c.expenses,
    c.day_income,
    c.day_expenses,
    m.expenses,
    m.day_expenses
  FROM c, m;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_summary() TO authenticated, service_role;

-- ===== 0020_owner_dashboard_daily_weight_count =====
CREATE OR REPLACE FUNCTION public.owner_dashboard_summary()
RETURNS TABLE(
  total_weight numeric,
  chalan_count bigint,
  total_income numeric,
  chalan_expenses numeric,
  today_income numeric,
  today_chalan_expenses numeric,
  manual_expenses numeric,
  today_manual_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH c AS (
    SELECT
      coalesce(sum(weight) FILTER (WHERE date = dhaka_today), 0)::numeric AS weight,
      count(*) FILTER (WHERE date = dhaka_today)::bigint AS count,
      coalesce(sum(gross), 0)::numeric AS income,
      coalesce(sum(expenses), 0)::numeric AS expenses,
      coalesce(sum(gross) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income,
      coalesce(sum(expenses) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.chalans
    WHERE NOT deleted
  ), m AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.daily_expenses
  )
  SELECT
    c.weight,
    c.count,
    c.income,
    c.expenses,
    c.day_income,
    c.day_expenses,
    m.expenses,
    m.day_expenses
  FROM c, m;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_summary() TO authenticated, service_role;

-- ===== 0021_owner_dashboard_income_and_advance_totals =====
CREATE OR REPLACE FUNCTION public.owner_dashboard_summary()
RETURNS TABLE(
  total_weight numeric,
  chalan_count bigint,
  total_income numeric,
  chalan_expenses numeric,
  today_income numeric,
  today_chalan_expenses numeric,
  manual_expenses numeric,
  today_manual_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH c AS (
    SELECT
      coalesce(sum(weight) FILTER (WHERE date = dhaka_today), 0)::numeric AS weight,
      count(*) FILTER (WHERE date = dhaka_today)::bigint AS count,
      coalesce(sum(expenses), 0)::numeric AS income,
      coalesce(sum(expenses) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income
    FROM public.chalans
    WHERE NOT deleted
  ), m AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.daily_expenses
  )
  SELECT
    c.weight,
    c.count,
    c.income,
    0::numeric,
    c.day_income,
    0::numeric,
    m.expenses,
    m.day_expenses
  FROM c, m;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_summary() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('advance_paid', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('advance_paid', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;

-- ===== 0022_chalan_buyer_cash_collections =====
ALTER TABLE public.buyer_payments ADD COLUMN chalan_id uuid REFERENCES public.chalans(id);
CREATE UNIQUE INDEX buyer_payments_chalan_buyer_idx ON public.buyer_payments (chalan_id, buyer_id) WHERE chalan_id IS NOT NULL;
CREATE INDEX buyer_payments_chalan_cash_date_idx ON public.buyer_payments (date) WHERE chalan_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.get_chalan_cash(_id uuid)
RETURNS TABLE(buyer_id uuid, name text, amount numeric, payment_date date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.has_module_permission('chalans','view') THEN RAISE EXCEPTION 'Permission denied'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.chalans WHERE id=_id AND NOT deleted) THEN RAISE EXCEPTION 'Chalan not found'; END IF;
 RETURN QUERY SELECT b.id, b.name, coalesce(p.amount,0), p.date
 FROM public.buyers b LEFT JOIN public.buyer_payments p ON p.buyer_id=b.id AND p.chalan_id=_id
 WHERE EXISTS(SELECT 1 FROM public.chalans c CROSS JOIN LATERAL jsonb_array_elements(c.items) i WHERE c.id=_id AND public.normalize_buyer_name(i->>'buyer')=public.normalize_buyer_name(b.name)) OR p.id IS NOT NULL
 ORDER BY b.name;
END $$;
CREATE OR REPLACE FUNCTION public.save_chalan_cash(_id uuid, _buyer uuid, _amount numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.chalans; existing_id uuid;
BEGIN
 IF NOT public.has_module_permission('chalans','edit') THEN RAISE EXCEPTION 'Permission denied'; END IF;
 IF _amount IS NULL OR _amount < 0 OR _amount > 100000000 OR _amount::text IN ('NaN','Infinity','-Infinity') THEN RAISE EXCEPTION 'Invalid amount'; END IF;
 SELECT * INTO c FROM public.chalans WHERE id=_id AND NOT deleted FOR UPDATE;
 IF NOT FOUND OR c.number IS NULL THEN RAISE EXCEPTION 'Only printed chalans accept cash'; END IF;
 SELECT id INTO existing_id FROM public.buyer_payments WHERE chalan_id=_id AND buyer_id=_buyer;
 IF existing_id IS NULL AND NOT EXISTS(SELECT 1 FROM public.buyers b CROSS JOIN LATERAL jsonb_array_elements(c.items) i WHERE b.id=_buyer AND public.normalize_buyer_name(b.name)=public.normalize_buyer_name(i->>'buyer')) THEN RAISE EXCEPTION 'Buyer not in chalan'; END IF;
 IF _amount=0 THEN
  IF existing_id IS NOT NULL THEN
   IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete payment'; END IF;
   DELETE FROM public.buyer_payments WHERE id=existing_id;
  END IF;
 ELSIF existing_id IS NOT NULL THEN
  UPDATE public.buyer_payments SET amount=_amount WHERE id=existing_id;
 ELSE
  INSERT INTO public.buyer_payments(buyer_id,chalan_id,date,amount,note,created_by)
  VALUES(_buyer,_id,(now() AT TIME ZONE 'Asia/Dhaka')::date,_amount,'চালান থেকে নগদ গ্রহণ',auth.uid());
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.chalan_cash_total(_date date)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Permission denied'; END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.buyer_payments WHERE date=_date AND chalan_id IS NOT NULL);
END $$;
REVOKE ALL ON FUNCTION public.get_chalan_cash(uuid), public.save_chalan_cash(uuid,uuid,numeric), public.chalan_cash_total(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_chalan_cash(uuid), public.save_chalan_cash(uuid,uuid,numeric), public.chalan_cash_total(date) TO authenticated, service_role;

-- ===== 0023_validate_chalan_cash_links =====
CREATE OR REPLACE FUNCTION public.validate_chalan_cash_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.chalan_id IS DISTINCT FROM OLD.chalan_id THEN RAISE EXCEPTION 'Payment chalan cannot change'; END IF;
 IF TG_OP='INSERT' AND NEW.chalan_id IS NOT NULL THEN
  IF NOT public.has_module_permission('chalans','edit') THEN RAISE EXCEPTION 'Permission denied'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.chalans c JOIN public.buyers b ON b.id=NEW.buyer_id CROSS JOIN LATERAL jsonb_array_elements(c.items) i WHERE c.id=NEW.chalan_id AND NOT c.deleted AND c.number IS NOT NULL AND public.normalize_buyer_name(b.name)=public.normalize_buyer_name(i->>'buyer')) THEN RAISE EXCEPTION 'Invalid chalan buyer'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER buyer_payments_validate_chalan BEFORE INSERT OR UPDATE ON public.buyer_payments FOR EACH ROW EXECUTE FUNCTION public.validate_chalan_cash_link();

-- ===== 0024_repeatable_manager_cash_additions =====
CREATE TABLE public.advance_cash_additions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 date date NOT NULL,
 amount numeric NOT NULL CHECK (amount > 0 AND amount <= 100000000),
 created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX advance_cash_additions_date_idx ON public.advance_cash_additions(date, created_at);
CREATE INDEX advance_cash_additions_creator_idx ON public.advance_cash_additions(created_by);
GRANT SELECT, INSERT, DELETE ON public.advance_cash_additions TO authenticated;
GRANT ALL ON public.advance_cash_additions TO service_role;
ALTER TABLE public.advance_cash_additions ENABLE ROW LEVEL SECURITY;
CREATE POLICY cash_additions_read ON public.advance_cash_additions FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY cash_additions_create ON public.advance_cash_additions FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))) AND created_by=(select auth.uid()));
CREATE POLICY cash_additions_delete ON public.advance_cash_additions FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()),'admin')));

-- ===== 0025_manager_cash_addition_totals =====
CREATE OR REPLACE FUNCTION public.manager_cash_addition_total(_date date)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Permission denied'; END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.advance_cash_additions WHERE date=_date);
END $$;
REVOKE ALL ON FUNCTION public.manager_cash_addition_total(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manager_cash_addition_total(date) TO authenticated, service_role;

-- ===== 0026_manager_surplus_water_fields =====
ALTER TABLE public.advance_day_entries DROP CONSTRAINT advance_day_entries_field_check;
ALTER TABLE public.advance_day_entries ADD CONSTRAINT advance_day_entries_field_check CHECK (field IN ('opening_cash', 'cash_sales', 'old_collect', 'advance_collect', 'debt_payment', 'purchase', 'misc', 'extra_1', 'extra_2', 'surplus', 'water', 'total_due'));

-- ===== 0027_editable_chalan_number =====
-- Allow users with chalan edit permission to change a saved chalan's number.
-- A printed number can be changed but not cleared; numbers stay 1..10000 and unique per date.
CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN NEW.number := NULL;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' AND NEW.number IS DISTINCT FROM OLD.number THEN
  IF NEW.number IS NULL OR NOT public.has_module_permission('chalans','edit') THEN NEW.number := OLD.number;
  ELSIF NEW.number < 1 OR NEW.number > 10000 THEN RAISE EXCEPTION 'Invalid chalan number';
  END IF;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.extra := coalesce(NEW.extra, 0);
 IF NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=coalesce(NEW.tax_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.labor:=coalesce(NEW.labor_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra;
 NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END;
$function$;

-- ===== 0028_chalan_number_on_create =====
-- A new chalan may be given its number when it is created (1..10000, unique per date);
-- left empty, it is still numbered on first print.
CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.number IS NOT NULL AND (NEW.number < 1 OR NEW.number > 10000) THEN RAISE EXCEPTION 'Invalid chalan number'; END IF;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' AND NEW.number IS DISTINCT FROM OLD.number THEN
  IF NEW.number IS NULL OR NOT public.has_module_permission('chalans','edit') THEN NEW.number := OLD.number;
  ELSIF NEW.number < 1 OR NEW.number > 10000 THEN RAISE EXCEPTION 'Invalid chalan number';
  END IF;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.extra := coalesce(NEW.extra, 0);
 IF NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=coalesce(NEW.tax_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.labor:=coalesce(NEW.labor_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.commission:=floor(NEW.gross*NEW.commission_rate/100);
 NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra;
 NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END;
$function$;

-- ===== 0029_supplier_sheet_misc_expenses =====
-- বিক্রেতাদের হিসাব: the বিবিধ sub-columns (বক্সিস entries, নাস্তা, সমিতি, খাজনা, ক্যাশব্যাক, গ্রামীণ)
-- count as owner-dashboard expenses, like অগ্রিম প্রদান and the old single বিবিধ.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_today', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;


-- ===== 0030_advance_party_names =====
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

-- ===== 0031_advance_ledger =====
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

-- ===== 0032_advance_entries_repeatable =====
-- অগ্রিম প্রদান / অগ্রিম আদায় are now added one at a time with the ইনপুট button: each is its own
-- entry "advance_paid:<id>" / "advance_collect:<id>" (the old single fields stay valid).
-- The dashboard, name suggestions and অগ্রিম খাতা count both forms; the ledger reports the base field.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.advance_name_suggestions(_date date)
RETURNS TABLE(name text, balance numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH names AS (
    SELECT btrim(regexp_replace(supplier_name, '\s+', ' ', 'g')) AS name
    FROM public.chalans WHERE NOT deleted
    UNION ALL
    SELECT coalesce(party, supplier) FROM public.advance_entries
    WHERE split_part(field, ':', 1) IN ('advance_paid', 'advance_collect')
  ), keyed AS (
    SELECT lower(name) AS k, min(name) AS name FROM names WHERE name <> '' GROUP BY 1
  ), bal AS (
    SELECT lower(coalesce(party, supplier)) AS k,
      sum(CASE WHEN split_part(field, ':', 1) = 'advance_paid' THEN amount ELSE -amount END) AS balance
    FROM public.advance_entries
    WHERE split_part(field, ':', 1) IN ('advance_paid', 'advance_collect') AND date <= _date
    GROUP BY 1
  )
  SELECT keyed.name, coalesce(bal.balance, 0)
  FROM keyed LEFT JOIN bal USING (k)
  ORDER BY keyed.name;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_name_suggestions(date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_name_suggestions(date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.advance_ledger(_from date, _to date)
RETURNS TABLE(id uuid, date date, field text, name text, address text, amount numeric)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT e.id, e.date, split_part(e.field, ':', 1) AS field, coalesce(e.party, e.supplier) AS name,
    coalesce((
      SELECT c.address FROM public.chalans c
      WHERE NOT c.deleted AND btrim(c.address) <> ''
        AND lower(btrim(regexp_replace(c.supplier_name, '\s+', ' ', 'g'))) = lower(coalesce(e.party, e.supplier))
      ORDER BY c.date DESC, c.created_at DESC LIMIT 1
    ), '') AS address,
    e.amount
  FROM public.advance_entries e
  WHERE split_part(e.field, ':', 1) IN ('advance_paid', 'advance_collect') AND e.amount > 0
    AND e.date BETWEEN _from AND _to
  ORDER BY e.date, e.updated_at;
$$;
REVOKE EXECUTE ON FUNCTION public.advance_ledger(date, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.advance_ledger(date, date) TO authenticated, service_role;

-- ===== 0033_supplier_sheet_single_row =====
-- বিক্রেতাদের হিসাব is now one row per day instead of one per chalan supplier.
-- All advance_entries move to the fixed supplier key 'দৈনিক':
--  * old single অগ্রিম প্রদান / আদায় amounts become ইনপুট lines named after their supplier;
--  * other single fields of the same day are summed;
--  * বক্সিস and ইনপুট lines (unique keys) just move.
DELETE FROM public.advance_entries
WHERE field IN ('advance_paid', 'advance_collect') AND amount = 0;

UPDATE public.advance_entries
SET field = field || ':' || substr(md5(id::text), 1, 11),
    party = coalesce(party, supplier)
WHERE field IN ('advance_paid', 'advance_collect');

UPDATE public.advance_entries
SET party = supplier
WHERE party IS NULL AND split_part(field, ':', 1) IN ('advance_paid', 'advance_collect');

INSERT INTO public.advance_entries (date, supplier, field, amount, updated_by, updated_at)
SELECT date, 'দৈনিক', field, sum(amount), (array_agg(updated_by ORDER BY updated_at DESC))[1], max(updated_at)
FROM public.advance_entries
WHERE supplier <> 'দৈনিক' AND position(':' in field) = 0
GROUP BY date, field
ON CONFLICT (date, supplier, field)
DO UPDATE SET amount = public.advance_entries.amount + excluded.amount,
              updated_at = greatest(public.advance_entries.updated_at, excluded.updated_at);

DELETE FROM public.advance_entries
WHERE supplier <> 'দৈনিক' AND position(':' in field) = 0;

UPDATE public.advance_entries SET supplier = 'দৈনিক' WHERE supplier <> 'দৈনিক';

-- ===== 0034_supplier_sheet_more_misc =====
-- বিক্রেতাদের হিসাব বিবিধ gains লিংক, তেল, দান, অফেরতযোগ্য: count them as owner-dashboard expenses.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;

-- ===== 0035_supplier_sheet_rent_ebill =====
-- বিক্রেতাদের হিসাব বিবিধ gains Rent and E-BILL: count them as owner-dashboard expenses.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses,
    e.day_expenses + d.day_expenses
  FROM e, d;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;

-- ===== 0036_manager_salary =====
-- ম্যানাজার বেতন: 22 employee columns (names typed once, shared by every month), each day's pay per
-- employee, and a hand-typed attendance count + note per day. The day's total feeds আয় ব্যয় বেতন.
CREATE TABLE public.salary_staff (
  slot smallint PRIMARY KEY CHECK (slot BETWEEN 1 AND 22),
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 100),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.salary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 22),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, slot)
);
CREATE TABLE public.salary_attendance (
  date date PRIMARY KEY,
  present integer CHECK (present IS NULL OR present BETWEEN 0 AND 1000),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_staff TO authenticated;
GRANT ALL ON public.salary_staff TO service_role;
ALTER TABLE public.salary_staff ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_staff_read ON public.salary_staff FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_create ON public.salary_staff FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_edit ON public.salary_staff FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_delete ON public.salary_staff FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_entries TO authenticated;
GRANT ALL ON public.salary_entries TO service_role;
ALTER TABLE public.salary_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_entries_read ON public.salary_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_create ON public.salary_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_edit ON public.salary_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_delete ON public.salary_entries FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_attendance TO authenticated;
GRANT ALL ON public.salary_attendance TO service_role;
ALTER TABLE public.salary_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_attendance_read ON public.salary_attendance FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_create ON public.salary_attendance FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_edit ON public.salary_attendance FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_delete ON public.salary_attendance FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- বেতন counts as an owner-dashboard expense (it no longer comes from daily_expenses).
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses + s.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses
  FROM e, d, s;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;

-- 0037_round_commission_unlimited_numbers
-- আড়ৎ (commission) is always a round figure: up to the next 10 taka (231 → 240).
-- Chalan numbers have no 10,000 limit any more (still whole numbers from 1, unique per day).
CREATE OR REPLACE FUNCTION public.validate_chalan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE item jsonb; kg numeric; fraction numeric; rate numeric; exact_amount numeric; rebuilt jsonb := '[]'::jsonb;
BEGIN
 IF TG_OP='UPDATE' AND coalesce(auth.role(),'') <> 'service_role' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Creator cannot change'; END IF;
  IF NEW.deleted IS DISTINCT FROM OLD.deleted AND NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Only admin can delete'; END IF;
 END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.number IS NOT NULL AND NEW.number < 1 THEN RAISE EXCEPTION 'Invalid chalan number'; END IF;
 ELSIF coalesce(current_setting('aarat.assign_number', true),'') <> 'on' AND NEW.number IS DISTINCT FROM OLD.number THEN
  IF NEW.number IS NULL OR NOT public.has_module_permission('chalans','edit') THEN NEW.number := OLD.number;
  ELSIF NEW.number < 1 THEN RAISE EXCEPTION 'Invalid chalan number';
  END IF;
 END IF;
 IF NEW.commission_rate IS NULL OR NEW.commission_rate < 0 OR NEW.commission_rate > 100 THEN RAISE EXCEPTION 'Invalid commission rate'; END IF;
 NEW.extra := coalesce(NEW.extra, 0);
 IF NEW.extra < 0 OR NEW.extra > 100000000 THEN RAISE EXCEPTION 'Invalid suit charge'; END IF;
 NEW.weight:=0; NEW.gross:=0;
 FOR item IN SELECT value FROM jsonb_array_elements(NEW.items) LOOP
  kg:=(item->>'kg')::numeric; fraction:=(item->>'fraction')::numeric; rate:=(item->>'rate')::numeric;
  IF kg IS NULL OR fraction IS NULL OR rate IS NULL OR kg<0 OR fraction<0 OR fraction>=1 OR kg+fraction<=0 OR rate<=0 OR coalesce(length(trim(item->>'fish')),0)=0 THEN RAISE EXCEPTION 'Invalid invoice item'; END IF;
  exact_amount:=(kg+fraction)*rate;
  NEW.weight:=NEW.weight+kg+fraction; NEW.gross:=NEW.gross+floor(exact_amount);
  rebuilt:=rebuilt || jsonb_build_array(item || jsonb_build_object('exact',exact_amount,'total',floor(exact_amount)));
 END LOOP;
 NEW.items:=rebuilt;
 NEW.association:=30;
 NEW.tax:=coalesce(NEW.tax_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.labor:=coalesce(NEW.labor_override, ceil(round(NEW.weight/40*20, 8)/10)*10);
 NEW.commission:=ceil(round(NEW.gross*NEW.commission_rate/100, 8)/10)*10;
 NEW.advance:=0;
 NEW.expenses:=NEW.association+NEW.tax+NEW.labor+NEW.commission+NEW.extra;
 NEW.net:=NEW.gross-NEW.expenses; NEW.updated_at:=now();
 RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.assign_chalan_number(_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE result integer; d date;
BEGIN
 IF NOT public.has_module_permission('chalans','view') THEN RAISE EXCEPTION 'Permission denied'; END IF;
 PERFORM pg_advisory_xact_lock(5401001);
 SELECT number, date INTO result, d FROM public.chalans WHERE id=_id AND NOT deleted;
 IF NOT FOUND THEN RAISE EXCEPTION 'Not found'; END IF;
 IF result IS NOT NULL THEN RETURN result; END IF;
 SELECT coalesce(max(number)+1,1) INTO result FROM public.chalans WHERE date=d;
 PERFORM set_config('aarat.assign_number','on',true);
 UPDATE public.chalans SET number=result WHERE id=_id;
 PERFORM set_config('aarat.assign_number','off',true);
 RETURN result;
END; $function$;

-- 0038_buyer_nonrefundable
-- দাগ অফেরতযোগ্য: one amount per buyer per day, typed on the দাগ page. It is an expense only:
-- it feeds the আয় ব্যয় অফের column and the owner dashboard's expenses, and does NOT change the
-- buyer's অবশিষ্ট (dag_entries ignores it). Clearing a cell stores 0.
CREATE TABLE public.buyer_nonrefundable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  buyer_id uuid NOT NULL REFERENCES public.buyers(id) ON DELETE CASCADE,
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, buyer_id)
);
CREATE INDEX buyer_nonrefundable_buyer_idx ON public.buyer_nonrefundable (buyer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.buyer_nonrefundable TO authenticated;
GRANT ALL ON public.buyer_nonrefundable TO service_role;
ALTER TABLE public.buyer_nonrefundable ENABLE ROW LEVEL SECURITY;
-- Read by the দাগ page and by the আয় ব্যয় sheet (অফের).
CREATE POLICY buyer_nonrefundable_read ON public.buyer_nonrefundable FOR SELECT TO authenticated
  USING ((select public.has_module_permission('dues','view')) OR (select public.has_module_permission('expenses','view')));
CREATE POLICY buyer_nonrefundable_create ON public.buyer_nonrefundable FOR INSERT TO authenticated
  WITH CHECK (((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit'))) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_nonrefundable_edit ON public.buyer_nonrefundable FOR UPDATE TO authenticated
  USING ((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit')))
  WITH CHECK (((select public.has_module_permission('dues','create')) OR (select public.has_module_permission('dues','edit'))) AND updated_by = (select auth.uid()));
CREATE POLICY buyer_nonrefundable_delete ON public.buyer_nonrefundable FOR DELETE TO authenticated
  USING ((select public.has_role((select auth.uid()), 'admin')));

-- Merging buyers carries their অফেরতযোগ্য along (same day amounts add up).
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
  INSERT INTO public.buyer_nonrefundable(date, buyer_id, amount, updated_by, updated_at)
    SELECT date, _keep, amount, updated_by, updated_at FROM public.buyer_nonrefundable WHERE buyer_id = _drop
    ON CONFLICT (date, buyer_id) DO UPDATE SET amount = public.buyer_nonrefundable.amount + excluded.amount, updated_at = now();
  DELETE FROM public.buyer_nonrefundable WHERE buyer_id = _drop;
  PERFORM public.rewrite_buyer_name(drop_name, keep_name);
  DELETE FROM public.buyers WHERE id = _drop;
  INSERT INTO public.activity_log(user_id, action, table_name, record_id) VALUES (auth.uid(), 'পাইকার একত্র', 'buyers', _keep);
END $function$;

-- Owner dashboard expenses include দাগ অফেরতযোগ্য.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
 RETURNS TABLE(advance_income numeric, today_advance_income numeric, advance_expenses numeric, today_advance_expenses numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  ), n AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.buyer_nonrefundable
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses + s.expenses + n.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses + n.day_expenses
  FROM e, d, s, n;
END;
$function$;

-- 0039_advances_permission
-- ম্যানাজার (advance sheet, day closing, cash additions) and বেতন follow the owner's "advances"
-- permission instead of letting every active user in. The আয় ব্যয় sheet is built from these
-- tables, so users who may view আয় ব্যয় can still read them. Deleting stays admin-only.
-- advance_ledger and advance_name_suggestions run as the caller, so these rules cover them too.

DROP POLICY IF EXISTS advance_read ON public.advance_entries;
CREATE POLICY advance_read ON public.advance_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS advance_create ON public.advance_entries;
CREATE POLICY advance_create ON public.advance_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS advance_edit ON public.advance_entries;
CREATE POLICY advance_edit ON public.advance_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS advance_day_read ON public.advance_day_entries;
CREATE POLICY advance_day_read ON public.advance_day_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS advance_day_create ON public.advance_day_entries;
CREATE POLICY advance_day_create ON public.advance_day_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS advance_day_edit ON public.advance_day_entries;
CREATE POLICY advance_day_edit ON public.advance_day_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS cash_additions_read ON public.advance_cash_additions;
CREATE POLICY cash_additions_read ON public.advance_cash_additions FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS cash_additions_create ON public.advance_cash_additions;
CREATE POLICY cash_additions_create ON public.advance_cash_additions FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) AND created_by = (select auth.uid()));

DROP POLICY IF EXISTS salary_staff_read ON public.salary_staff;
CREATE POLICY salary_staff_read ON public.salary_staff FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_staff_create ON public.salary_staff;
CREATE POLICY salary_staff_create ON public.salary_staff FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_staff_edit ON public.salary_staff;
CREATE POLICY salary_staff_edit ON public.salary_staff FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS salary_entries_read ON public.salary_entries;
CREATE POLICY salary_entries_read ON public.salary_entries FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_entries_create ON public.salary_entries;
CREATE POLICY salary_entries_create ON public.salary_entries FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_entries_edit ON public.salary_entries;
CREATE POLICY salary_entries_edit ON public.salary_entries FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

DROP POLICY IF EXISTS salary_attendance_read ON public.salary_attendance;
CREATE POLICY salary_attendance_read ON public.salary_attendance FOR SELECT TO authenticated USING ((select public.has_module_permission('advances','view')) OR (select public.has_module_permission('expenses','view')));
DROP POLICY IF EXISTS salary_attendance_create ON public.salary_attendance;
CREATE POLICY salary_attendance_create ON public.salary_attendance FOR INSERT TO authenticated WITH CHECK (((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))));
DROP POLICY IF EXISTS salary_attendance_edit ON public.salary_attendance;
CREATE POLICY salary_attendance_edit ON public.salary_attendance FOR UPDATE TO authenticated USING ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit'))) WITH CHECK ((select public.has_module_permission('advances','create')) OR (select public.has_module_permission('advances','edit')));

-- দাগ অফেরতযোগ্য now also comes off the buyer's dues: it is subtracted from that day's নতুন
-- (charge), so অবশিষ্ট and later পুরাতন shrink too. It still feeds আয় ব্যয় অফের as before.
CREATE OR REPLACE FUNCTION public.dag_entries(_until date)
 RETURNS TABLE(buyer_id uuid, entry_date date, charge numeric, paid numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    UNION ALL
    SELECT n.buyer_id, n.date, -n.amount, 0 FROM public.buyer_nonrefundable n WHERE n.date <= _until AND n.amount > 0
  )
  SELECT bid, d, sum(amt), sum(p) FROM merged GROUP BY bid, d;
END $function$;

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

-- পুরো দিনের হিসাব আজকের বিবিধ is now the বিক্রেতাদের হিসাব মোট বিবিধ (computed, not typed). Those
-- বিবিধ amounts are already counted as expenses from advance_entries, so the dashboard no longer adds
-- a typed advance_day_entries `misc` (it would count the same money twice).
-- পুর্বের জের আদায় is likewise the day's দাগ জমা (buyer_payments not made on a chalan), so the
-- dashboard counts those payments instead of a typed `old_collect`. Its অগ্রিম আদায় is the
-- বিক্রেতাদের হিসাব অগ্রিম আদায় lines, already counted from advance_entries, so a typed
-- `advance_collect` is no longer added either.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
 RETURNS TABLE(advance_income numeric, today_advance_income numeric, advance_expenses numeric, today_advance_expenses numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field = 'cash_sales'), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field = 'cash_sales'), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  ), n AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.buyer_nonrefundable
  ), p AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income
    FROM public.buyer_payments
    WHERE chalan_id IS NULL
  )
  SELECT
    e.income + d.income + p.income,
    e.day_income + d.day_income + p.day_income,
    e.expenses + d.expenses + s.expenses + n.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses + n.day_expenses
  FROM e, d, s, n, p;
END;
$function$;

-- সাপ্লাইয়ার খতিয়ান: the owner can delete (hide) a supplier. Suppliers are not a table of their own
-- (the list comes from the chalans' বিক্রেতা names), so a hidden name is kept here. Nothing else is
-- touched: the supplier's chalans and every total stay as they were. A new chalan from that supplier
-- (or a chalan renamed to it) brings the name back, so that sale is never hidden.
CREATE TABLE IF NOT EXISTS public.hidden_suppliers (
  key text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) <= 200),
  hidden_at timestamptz NOT NULL DEFAULT now(),
  hidden_by uuid REFERENCES public.profiles(id)
);
ALTER TABLE public.hidden_suppliers ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.hidden_suppliers TO authenticated;
GRANT ALL ON public.hidden_suppliers TO service_role;
DROP POLICY IF EXISTS hidden_suppliers_read ON public.hidden_suppliers;
CREATE POLICY hidden_suppliers_read ON public.hidden_suppliers FOR SELECT TO authenticated
  USING (public.is_active_user(auth.uid()));

CREATE OR REPLACE FUNCTION public.hide_supplier(_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  k text := public.normalize_buyer_name(_name);
  shown text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the owner can delete a supplier'; END IF;
  IF k = '' OR NOT EXISTS (SELECT 1 FROM public.chalans c WHERE public.normalize_buyer_name(c.supplier_name) = k) THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;
  INSERT INTO public.hidden_suppliers(key, name, hidden_by) VALUES (k, left(shown, 200), auth.uid())
  ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, hidden_at = now(), hidden_by = EXCLUDED.hidden_by;
  INSERT INTO public.activity_log(user_id, action, table_name, details)
  VALUES (auth.uid(), 'সাপ্লাইয়ার মুছে ফেলা', 'hidden_suppliers', shown);
END $function$;
REVOKE ALL ON FUNCTION public.hide_supplier(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hide_supplier(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.unhide_chalan_supplier()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT NEW.deleted AND (TG_OP = 'INSERT'
      OR public.normalize_buyer_name(NEW.supplier_name) IS DISTINCT FROM public.normalize_buyer_name(OLD.supplier_name)) THEN
    DELETE FROM public.hidden_suppliers WHERE key = public.normalize_buyer_name(NEW.supplier_name);
  END IF;
  RETURN NULL;
END $function$;
REVOKE ALL ON FUNCTION public.unhide_chalan_supplier() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS chalans_unhide_supplier ON public.chalans;
CREATE TRIGGER chalans_unhide_supplier AFTER INSERT OR UPDATE OF supplier_name ON public.chalans
FOR EACH ROW EXECUTE FUNCTION public.unhide_chalan_supplier();

-- Security hardening (no change for the real accounts):
-- 1. An account counts as active only with a role. Accounts are made by the owner (service role adds
--    the role); a self-made sign-up through the public API gets a profile (active by default) but no
--    role, so it can no longer pass is_active_user.
CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=_user_id AND p.active)
  AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=_user_id); $function$;

-- 2. The ম্যানাজার page day totals need the same permission as the page (advances or expenses view).
CREATE OR REPLACE FUNCTION public.chalan_cash_total(_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT (public.has_module_permission('advances','view') OR public.has_module_permission('expenses','view')) THEN
   RAISE EXCEPTION 'Permission denied';
 END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.buyer_payments WHERE date=_date AND chalan_id IS NOT NULL);
END $function$;

CREATE OR REPLACE FUNCTION public.manager_cash_addition_total(_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT (public.has_module_permission('advances','view') OR public.has_module_permission('expenses','view')) THEN
   RAISE EXCEPTION 'Permission denied';
 END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.advance_cash_additions WHERE date=_date);
END $function$;

-- 3. Fixed search_path (database linter).
ALTER FUNCTION public.sheet_row_key(text, jsonb) SET search_path = public;

-- 4. Trigger functions are never called directly: nobody needs EXECUTE (triggers still fire).
REVOKE ALL ON FUNCTION public.buyer_renamed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_chalan_buyers() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_profile_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_chalan_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_buyer_payment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_chalan_cash_link() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- 5. Signed-out visitors (anon) use no table: the site reads data only when signed in, or on the
--    server. RLS already gave anon no rows; this removes the table rights as a second lock.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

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

-- পুর্বের জের আদায় can be typed again on পুরো দিনের হিসাব, besides the day's দাগ জমা: the dashboard
-- counts the typed `old_collect` as income as well as those payments.
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
 RETURNS TABLE(advance_income numeric, today_advance_income numeric, advance_expenses numeric, today_advance_expenses numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  ), n AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.buyer_nonrefundable
  ), p AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_income
    FROM public.buyer_payments
    WHERE chalan_id IS NULL
  )
  SELECT
    e.income + d.income + p.income,
    e.day_income + d.day_income + p.day_income,
    e.expenses + d.expenses + s.expenses + n.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses + n.day_expenses
  FROM e, d, s, n, p;
END;
$function$;

-- সাপ্লাইয়ারের নাম, ঠিকানা ও ফোন that must stay when their chalans are removed (the owner starts the
-- accounts again). Suppliers otherwise come only from the chalans. Written by the owner's reset and
-- by update_saved_supplier; a newer chalan of the same name still decides the shown address / phone.
CREATE TABLE IF NOT EXISTS public.saved_suppliers (
  key text PRIMARY KEY,
  name text NOT NULL CHECK (char_length(name) <= 200),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 300),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 30),
  saved_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.saved_suppliers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_suppliers FROM anon, authenticated;
GRANT SELECT ON public.saved_suppliers TO authenticated;
GRANT ALL ON public.saved_suppliers TO service_role;
DROP POLICY IF EXISTS saved_suppliers_read ON public.saved_suppliers;
CREATE POLICY saved_suppliers_read ON public.saved_suppliers FOR SELECT TO authenticated
  USING (public.has_module_permission('chalans','view'));

-- Change a saved supplier's details; returns false when the name is not saved.
CREATE OR REPLACE FUNCTION public.update_saved_supplier(_old text, _name text, _address text, _phone text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  old_key text := public.normalize_buyer_name(_old);
  new_key text := public.normalize_buyer_name(_name);
BEGIN
  IF NOT public.has_module_permission('chalans','edit') THEN RAISE EXCEPTION 'Permission denied'; END IF;
  IF new_key = '' THEN RAISE EXCEPTION 'Name required'; END IF;
  DELETE FROM public.saved_suppliers WHERE key = old_key;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.saved_suppliers(key, name, address, phone) VALUES (new_key, _name, _address, _phone)
  ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, phone = EXCLUDED.phone, saved_at = now();
  INSERT INTO public.activity_log(user_id, action, table_name, details)
  VALUES (auth.uid(), 'সাপ্লাইয়ারের তথ্য সম্পাদনা', 'saved_suppliers', _old || ' → ' || concat_ws(', ', _name, nullif(_address, ''), nullif(_phone, '')));
  RETURN true;
END $function$;
REVOKE ALL ON FUNCTION public.update_saved_supplier(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_saved_supplier(text, text, text, text) TO authenticated;

-- A saved supplier without chalans can be deleted (hidden) too.
CREATE OR REPLACE FUNCTION public.hide_supplier(_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  k text := public.normalize_buyer_name(_name);
  shown text := regexp_replace(btrim(coalesce(_name, '')), '\s+', ' ', 'g');
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only the owner can delete a supplier'; END IF;
  IF k = '' OR NOT (EXISTS (SELECT 1 FROM public.chalans c WHERE public.normalize_buyer_name(c.supplier_name) = k)
      OR EXISTS (SELECT 1 FROM public.saved_suppliers s WHERE s.key = k)) THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;
  INSERT INTO public.hidden_suppliers(key, name, hidden_by) VALUES (k, left(shown, 200), auth.uid())
  ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, hidden_at = now(), hidden_by = EXCLUDED.hidden_by;
  INSERT INTO public.activity_log(user_id, action, table_name, details)
  VALUES (auth.uid(), 'সাপ্লাইয়ার মুছে ফেলা', 'hidden_suppliers', shown);
END $function$;

-- পাইকারের দর: always ৳1 more than the chalan (supplier) rate: ১২৩ → ১২৪, ১২০ → ১২১. Replaces the
-- rounding up to the next ৫ (0048). Same rule as buyerRate in src/lib/chalan-schema.ts.
CREATE OR REPLACE FUNCTION public.buyer_rate(_rate numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ SELECT CASE WHEN _rate IS NULL OR _rate <= 0 THEN _rate ELSE _rate + 1 END $function$;
