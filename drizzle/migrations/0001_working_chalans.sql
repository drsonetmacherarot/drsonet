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