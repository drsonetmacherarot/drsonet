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
