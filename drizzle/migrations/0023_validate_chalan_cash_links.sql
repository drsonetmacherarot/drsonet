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