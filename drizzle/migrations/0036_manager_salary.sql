-- ম্যানাজার বেতন: 22 employee columns (names typed once, shared by every month), each day's pay per
-- employee, and a hand-typed attendance count + note per day. The day's total feeds আয় ব্যয় বেতন.
CREATE TABLE public.salary_staff (
  slot smallint PRIMARY KEY CHECK (slot BETWEEN 1 AND 22),
  name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 100),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.salary_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 22),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000000),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (date, slot)
);
CREATE TABLE public.salary_attendance (
  date date PRIMARY KEY,
  present integer CHECK (present IS NULL OR present BETWEEN 0 AND 1000),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_staff TO authenticated;
GRANT ALL ON public.salary_staff TO service_role;
ALTER TABLE public.salary_staff ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_staff_read ON public.salary_staff FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_create ON public.salary_staff FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_edit ON public.salary_staff FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_staff_delete ON public.salary_staff FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_entries TO authenticated;
GRANT ALL ON public.salary_entries TO service_role;
ALTER TABLE public.salary_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_entries_read ON public.salary_entries FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_create ON public.salary_entries FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_edit ON public.salary_entries FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_entries_delete ON public.salary_entries FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.salary_attendance TO authenticated;
GRANT ALL ON public.salary_attendance TO service_role;
ALTER TABLE public.salary_attendance ENABLE ROW LEVEL SECURITY;
CREATE POLICY salary_attendance_read ON public.salary_attendance FOR SELECT TO authenticated USING ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_create ON public.salary_attendance FOR INSERT TO authenticated WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_edit ON public.salary_attendance FOR UPDATE TO authenticated USING ((select public.is_active_user((select auth.uid())))) WITH CHECK ((select public.is_active_user((select auth.uid()))));
CREATE POLICY salary_attendance_delete ON public.salary_attendance FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

-- বেতন counts as an owner-dashboard expense (it no longer comes from daily_expenses).
CREATE OR REPLACE FUNCTION public.owner_dashboard_advance_summary()
RETURNS TABLE(
  advance_income numeric,
  today_advance_income numeric,
  advance_expenses numeric,
  today_advance_expenses numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  dhaka_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only admin can view owner dashboard';
  END IF;

  RETURN QUERY
  WITH e AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('cash_today', 'old_collect', 'advance_collect') OR field LIKE 'advance\_collect:%')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND (field IN ('advance_paid', 'misc', 'breakfast', 'association', 'tax', 'cashback', 'grameen', 'link', 'oil', 'donation', 'nonrefundable', 'rent', 'ebill') OR field LIKE 'boxys:%' OR field LIKE 'advance\_paid:%')), 0)::numeric AS day_expenses
    FROM public.advance_entries
  ), d AS (
    SELECT
      coalesce(sum(amount) FILTER (WHERE field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS income,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('cash_sales', 'old_collect', 'advance_collect')), 0)::numeric AS day_income,
      coalesce(sum(amount) FILTER (WHERE field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today AND field IN ('debt_payment', 'purchase', 'misc')), 0)::numeric AS day_expenses
    FROM public.advance_day_entries
  ), s AS (
    SELECT
      coalesce(sum(amount), 0)::numeric AS expenses,
      coalesce(sum(amount) FILTER (WHERE date = dhaka_today), 0)::numeric AS day_expenses
    FROM public.salary_entries
  )
  SELECT
    e.income + d.income,
    e.day_income + d.day_income,
    e.expenses + d.expenses + s.expenses,
    e.day_expenses + d.day_expenses + s.day_expenses
  FROM e, d, s;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_dashboard_advance_summary() TO authenticated, service_role;
