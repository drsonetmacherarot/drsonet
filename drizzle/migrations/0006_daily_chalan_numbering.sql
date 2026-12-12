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