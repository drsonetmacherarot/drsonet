CREATE OR REPLACE FUNCTION public.manager_cash_addition_total(_date date)
RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF NOT public.is_active_user(auth.uid()) THEN RAISE EXCEPTION 'Permission denied'; END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.advance_cash_additions WHERE date=_date);
END $$;
REVOKE ALL ON FUNCTION public.manager_cash_addition_total(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manager_cash_addition_total(date) TO authenticated, service_role;