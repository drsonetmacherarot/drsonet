-- পাইকারের দর: always ৳1 more than the chalan (supplier) rate: ১২৩ → ১২৪, ১২০ → ১২১. Replaces the
-- rounding up to the next ৫ (0048). Same rule as buyerRate in src/lib/chalan-schema.ts.
CREATE OR REPLACE FUNCTION public.buyer_rate(_rate numeric)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$ SELECT CASE WHEN _rate IS NULL OR _rate <= 0 THEN _rate ELSE _rate + 1 END $function$;
