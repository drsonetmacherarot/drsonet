-- Security hardening (no change for the real accounts):
-- 1. An account counts as active only with a role. Accounts are made by the owner (service role adds
--    the role); a self-made sign-up through the public API gets a profile (active by default) but no
--    role, so it can no longer pass is_active_user.
CREATE OR REPLACE FUNCTION public.is_active_user(_user_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=_user_id AND p.active)
  AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=_user_id); $function$;

-- 2. The ম্যানাজার page day totals need the same permission as the page (advances or expenses view).
CREATE OR REPLACE FUNCTION public.chalan_cash_total(_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT (public.has_module_permission('advances','view') OR public.has_module_permission('expenses','view')) THEN
   RAISE EXCEPTION 'Permission denied';
 END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.buyer_payments WHERE date=_date AND chalan_id IS NOT NULL);
END $function$;

CREATE OR REPLACE FUNCTION public.manager_cash_addition_total(_date date)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF NOT (public.has_module_permission('advances','view') OR public.has_module_permission('expenses','view')) THEN
   RAISE EXCEPTION 'Permission denied';
 END IF;
 RETURN (SELECT coalesce(sum(amount),0) FROM public.advance_cash_additions WHERE date=_date);
END $function$;

-- 3. Fixed search_path (database linter).
ALTER FUNCTION public.sheet_row_key(text, jsonb) SET search_path = public;

-- 4. Trigger functions are never called directly: nobody needs EXECUTE (triggers still fire).
REVOKE ALL ON FUNCTION public.buyer_renamed() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_chalan_buyers() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.create_profile_on_signup() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_chalan_delete() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_buyer_payment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_chalan_cash_link() FROM PUBLIC, anon, authenticated;
DO $$ BEGIN
  IF to_regprocedure('public.rls_auto_enable()') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

-- 5. Signed-out visitors (anon) use no table: the site reads data only when signed in, or on the
--    server. RLS already gave anon no rows; this removes the table rights as a second lock.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;
