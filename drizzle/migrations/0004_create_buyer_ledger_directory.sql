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