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