WITH surumler AS (
    SELECT *,
        min(surum) OVER donemler AS ilk_surum,
        max(surum) OVER donemler AS son_surum,
        count(*) OVER donemler - 1 AS revizyon_sayisi
    FROM revizyon_pilot.gozlemler
    WHERE seri = $1 AND donem BETWEEN $2 AND $3
    WINDOW donemler AS (PARTITION BY donem)
),
donemler AS (
    SELECT ilk.donem, ilk.deger::text AS ilk, son.deger::text AS son,
        (son.deger - ilk.deger)::text AS fark,
        ilk.kayit_gunu AS ilk_kayit, son.kayit_gunu AS son_kayit,
        ilk.git_commit AS ilk_commit, son.git_commit AS son_commit,
        ilk.ilk_yeni_donem, ilk.revizyon_sayisi
    FROM surumler AS ilk
    JOIN surumler AS son USING (donem)
    WHERE ilk.surum = ilk.ilk_surum AND son.surum = son.son_surum
        AND (NOT $4 OR ilk.revizyon_sayisi > 0)
)
SELECT jsonb_build_object(
    'seri', to_jsonb(s),
    'gozlemler', coalesce(
        (SELECT jsonb_agg(to_jsonb(d) ORDER BY d.donem) FROM donemler AS d), '[]'::jsonb
    )
)
FROM revizyon_pilot.seriler AS s
WHERE s.id = $1
