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