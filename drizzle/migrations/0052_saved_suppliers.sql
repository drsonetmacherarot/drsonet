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
