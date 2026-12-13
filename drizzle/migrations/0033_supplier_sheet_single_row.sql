-- বিক্রেতাদের হিসাব is now one row per day instead of one per chalan supplier.
-- All advance_entries move to the fixed supplier key 'দৈনিক':
--  * old single অগ্রিম প্রদান / আদায় amounts become ইনপুট lines named after their supplier;
--  * other single fields of the same day are summed;
--  * বক্সিস and ইনপুট lines (unique keys) just move.
DELETE FROM public.advance_entries
WHERE field IN ('advance_paid', 'advance_collect') AND amount = 0;

UPDATE public.advance_entries
SET field = field || ':' || substr(md5(id::text), 1, 11),
    party = coalesce(party, supplier)
WHERE field IN ('advance_paid', 'advance_collect');

UPDATE public.advance_entries
SET party = supplier
WHERE party IS NULL AND split_part(field, ':', 1) IN ('advance_paid', 'advance_collect');

INSERT INTO public.advance_entries (date, supplier, field, amount, updated_by, updated_at)
SELECT date, 'দৈনিক', field, sum(amount), (array_agg(updated_by ORDER BY updated_at DESC))[1], max(updated_at)
FROM public.advance_entries
WHERE supplier <> 'দৈনিক' AND position(':' in field) = 0
GROUP BY date, field
ON CONFLICT (date, supplier, field)
DO UPDATE SET amount = public.advance_entries.amount + excluded.amount,
              updated_at = greatest(public.advance_entries.updated_at, excluded.updated_at);

DELETE FROM public.advance_entries
WHERE supplier <> 'দৈনিক' AND position(':' in field) = 0;

UPDATE public.advance_entries SET supplier = 'দৈনিক' WHERE supplier <> 'দৈনিক';
