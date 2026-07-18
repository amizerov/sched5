SET NOCOUNT ON;
/*
declare @PrK_Plan  INT = 866,
        @YearEnter INT = 2025
drop table IF EXISTS #PlanGroups
drop table IF EXISTS #Activity

    Оптимизированный запрос подпланов для АИС «Расписание».

    Главное отличие от старой версии:
    1. Сначала выбираются только группы нужного плана и года набора.
    2. Последний статус ищется только для студентов этих групп через TOP (1).
    3. Активность по плану и подпланам считается за один проход GROUPING SETS.
    4. Сведения о специальности считаются одним набором, без двух OUTER APPLY
       для каждой строки подплана.

    Параметры:
      @PrK_Plan  INT
      @YearEnter INT
*/

/* Небольшой набор групп только выбранного плана и года набора. */
CREATE TABLE #PlanGroups
(
    NFirm            INT NOT NULL,
    PrK_Group_Stud   INT NOT NULL,
    Owner_Group      INT NOT NULL,
    FK_Sub_Plan      INT NULL,

    PRIMARY KEY CLUSTERED (NFirm, PrK_Group_Stud, Owner_Group)
);

INSERT INTO #PlanGroups
(
    NFirm,
    PrK_Group_Stud,
    Owner_Group,
    FK_Sub_Plan
)
SELECT DISTINCT
    gs.NFirm,
    gs.PrK_Group_Stud,
    gs.Owner,
    gs.FK_Sub_Plan
FROM dbo.Plan_Year_Enter AS pye
INNER JOIN dbo.Group_Stud AS gs
    ON gs.NFirm = pye.NFirm
   AND gs.FK_Plan_Year = pye.PrK_Plan_Year
WHERE pye.FK_Plan = @PrK_Plan
  AND pye.Year_Enter = @YearEnter
OPTION (RECOMPILE);

/*
    Is_Plan_Total = 1 — итог по всему плану для основного подплана № 0.
    Is_Plan_Total = 0 — итог по конкретному FK_Sub_Plan.
*/
CREATE TABLE #Activity
(
    NFirm             INT NOT NULL,
    FK_Sub_Plan       INT NULL,
    Is_Plan_Total     BIT NOT NULL,
    Active_Groups     INT NOT NULL,
    Active_Students   INT NOT NULL
);

INSERT INTO #Activity
(
    NFirm,
    FK_Sub_Plan,
    Is_Plan_Total,
    Active_Groups,
    Active_Students
)
SELECT
    pg.NFirm,
    pg.FK_Sub_Plan,
    CONVERT(BIT, GROUPING(pg.FK_Sub_Plan)) AS Is_Plan_Total,
    COUNT(DISTINCT pg.PrK_Group_Stud) AS Active_Groups,
    COUNT(DISTINCT en.PrK_Entrant) AS Active_Students
FROM #PlanGroups AS pg
INNER JOIN dbo.Entrant AS en
    ON en.NFirm = pg.NFirm
   AND en.FK_Group_Stud = pg.PrK_Group_Stud
   AND en.Owner_Group = pg.Owner_Group
CROSS APPLY
(
    SELECT TOP (1)
        s.FK_Status_Type
    FROM dbo.Status AS s
    WHERE s.FK_Entrant = en.PrK_Entrant
      AND s.NFirm = en.NFirm
    ORDER BY
        s.Status_Date DESC,
        s.PrK_Status DESC
) AS last_status
WHERE last_status.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
GROUP BY GROUPING SETS
(
    (pg.NFirm),
    (pg.NFirm, pg.FK_Sub_Plan)
)
OPTION (RECOMPILE);

CREATE UNIQUE CLUSTERED INDEX IX_Activity
    ON #Activity (NFirm, Is_Plan_Total, FK_Sub_Plan);

;WITH SpecialtyInfo AS
(
    SELECT
        sps.NFirm,
        sps.FK_Sub_Plan,
        COUNT(*) OVER
        (
            PARTITION BY sps.NFirm, sps.FK_Sub_Plan
        ) AS Specialty_Count,
        spec.PrK_Spec AS Specialty_ID,
        spec.Mincod AS Specialty_Mincod,
        spec.OKSO AS Specialty_OKSO,
        spec.FK_Type_Spec AS Specialty_Type_ID,
        ts.Name_Type_Spec AS Specialty_Type_Name,
        ns.Name_Spec AS Specialty_Name,
        ROW_NUMBER() OVER
        (
            PARTITION BY sps.NFirm, sps.FK_Sub_Plan
            ORDER BY spec.PrK_Spec
        ) AS rn
    FROM dbo.Sub_Plan_Spec AS sps
    INNER JOIN dbo.Sub_Plan AS plan_sp
        ON plan_sp.PrK_Sub_Plan = sps.FK_Sub_Plan
       AND plan_sp.NFirm = sps.NFirm
       AND plan_sp.FK_Plan = @PrK_Plan
       AND plan_sp.IsExt <> 55
    INNER JOIN dbo.Spec AS spec
        ON spec.PrK_Spec = sps.FK_Spec
    LEFT JOIN dbo.Name_Spec AS ns
        ON ns.PrK_Name_Spec = spec.FK_Name_Spec
    LEFT JOIN dbo.Type_Spec AS ts
        ON ts.PrK_Type_Spec = spec.FK_Type_Spec
),
IndividualInfo AS
(
    SELECT
        esp.NFirm,
        esp.FK_Sub_Plan,
        COUNT(DISTINCT esp.FK_Entrant) AS Individual_Students
    FROM dbo.Entrant_Subplan AS esp
    INNER JOIN dbo.Sub_Plan AS individual_sp
        ON individual_sp.NFirm = esp.NFirm
       AND individual_sp.PrK_Sub_Plan = esp.FK_Sub_Plan
       AND individual_sp.FK_Plan = @PrK_Plan
       AND individual_sp.IsExt <> 55
    GROUP BY
        esp.NFirm,
        esp.FK_Sub_Plan
)
SELECT
    sp.FK_Plan AS Plan_ID,
    sp.PrK_Sub_Plan AS Sub_Plan_ID,
    sp.Sub_Plan_Name,
    sp.Sub_Plan_Num,
    sp.NFirm,

    ISNULL(si.Specialty_Count, 0) AS Specialty_Count,
    si.Specialty_ID,
    si.Specialty_Mincod,
    si.Specialty_OKSO,
    si.Specialty_Type_ID,
    si.Specialty_Type_Name,
    si.Specialty_Name,

    CASE
        WHEN sp.Sub_Plan_Num = 0
            THEN ISNULL(pa.Active_Groups, 0)
        ELSE ISNULL(sa.Active_Groups, 0)
    END AS Active_Groups,

    CASE
        WHEN sp.Sub_Plan_Num = 0
            THEN ISNULL(pa.Active_Students, 0)
        ELSE ISNULL(sa.Active_Students, 0)
    END AS Active_Students,

    ISNULL(ii.Individual_Students, 0) AS Individual_Students
FROM dbo.Sub_Plan AS sp
LEFT JOIN #Activity AS pa
    ON pa.NFirm = sp.NFirm
   AND pa.Is_Plan_Total = 1
   AND pa.FK_Sub_Plan IS NULL
LEFT JOIN #Activity AS sa
    ON sa.NFirm = sp.NFirm
   AND sa.Is_Plan_Total = 0
   AND sa.FK_Sub_Plan = sp.PrK_Sub_Plan
LEFT JOIN SpecialtyInfo AS si
    ON si.NFirm = sp.NFirm
   AND si.FK_Sub_Plan = sp.PrK_Sub_Plan
   AND si.rn = 1
LEFT JOIN IndividualInfo AS ii
    ON ii.NFirm = sp.NFirm
   AND ii.FK_Sub_Plan = sp.PrK_Sub_Plan
WHERE sp.FK_Plan = @PrK_Plan
  AND sp.IsExt <> 55
  AND
  (
      -- Основной подплан показываем всегда:
      -- его контингент считается по всему учебному плану.
      sp.Sub_Plan_Num = 0

      -- Остальные подпланы показываем только при наличии
      -- активных студентов в связанных с ними группах.
      OR sa.Active_Students > 0
  )
ORDER BY
    sp.Sub_Plan_Num,
    sp.PrK_Sub_Plan
OPTION (RECOMPILE);
