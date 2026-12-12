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