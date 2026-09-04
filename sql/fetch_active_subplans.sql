SET NOCOUNT ON;
/*
declare @NFirm     INT = 1,
        @PrK_Plan  INT = 671,
        @YearEnter INT = 2026
drop table IF EXISTS #PlanActiveStudents
drop table IF EXISTS #StudentSubplans

    Запрос подпланов для АИС «Расписание».

    1. Сначала выбираются активные студенты нужного плана и года набора.
    2. Основной подплан получает весь контингент плана.
    3. Обычный подплан получает студентов по Group_Stud.FK_Sub_Plan
       или по индивидуальной связи Entrant_Subplan.
    4. Все обычные подпланы возвращаются независимо от размера контингента.

    Параметры:
      @NFirm     INT
      @PrK_Plan  INT
      @YearEnter INT
*/

/* Активные студенты и их физические группы только выбранного плана и года набора. */
CREATE TABLE #PlanActiveStudents
(
    NFirm                 INT NOT NULL,
    FK_Plan               INT NOT NULL,
    PrK_Group_Stud        INT NOT NULL,
    Owner_Group           INT NOT NULL,
    Physical_Sub_Plan_ID  INT NULL,
    PrK_Entrant           INT NOT NULL,

    PRIMARY KEY CLUSTERED
    (
        NFirm,
        PrK_Entrant,
        PrK_Group_Stud,
        Owner_Group
    )
);

INSERT INTO #PlanActiveStudents
(
    NFirm,
    FK_Plan,
    PrK_Group_Stud,
    Owner_Group,
    Physical_Sub_Plan_ID,
    PrK_Entrant
)
SELECT DISTINCT
    gs.NFirm,
    pye.FK_Plan,
    gs.PrK_Group_Stud,
    gs.Owner,
    gs.FK_Sub_Plan,
    en.PrK_Entrant
FROM dbo.Plan_Year_Enter AS pye
INNER JOIN dbo.Group_Stud AS gs
    ON gs.NFirm = pye.NFirm
   AND gs.FK_Plan_Year = pye.PrK_Plan_Year
INNER JOIN dbo.Entrant AS en
    ON en.NFirm = gs.NFirm
   AND en.FK_Group_Stud = gs.PrK_Group_Stud
   AND en.Owner_Group = gs.Owner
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
WHERE pye.NFirm = @NFirm
  AND pye.FK_Plan = @PrK_Plan
  AND pye.Year_Enter = @YearEnter
  AND last_status.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
OPTION (RECOMPILE);

/*
    Каноническая принадлежность студента подплану:
    - основной подплан № 0 получает весь активный контингент плана;
    - обычный подплан получает студента по физической группе или Entrant_Subplan.
    DISTINCT не даёт учесть студента дважды, если существуют обе связи.
*/
CREATE TABLE #StudentSubplans
(
    NFirm             INT NOT NULL,
    FK_Plan           INT NOT NULL,
    PrK_Sub_Plan      INT NOT NULL,
    PrK_Entrant       INT NOT NULL,
    PrK_Group_Stud    INT NOT NULL,
    Owner_Group       INT NOT NULL,

    PRIMARY KEY CLUSTERED
    (
        NFirm,
        PrK_Sub_Plan,
        PrK_Entrant,
        PrK_Group_Stud,
        Owner_Group
    )
);

INSERT INTO #StudentSubplans
(
    NFirm,
    FK_Plan,
    PrK_Sub_Plan,
    PrK_Entrant,
    PrK_Group_Stud,
    Owner_Group
)
SELECT DISTINCT
    planStudent.NFirm,
    planStudent.FK_Plan,
    sp.PrK_Sub_Plan,
    planStudent.PrK_Entrant,
    planStudent.PrK_Group_Stud,
    planStudent.Owner_Group
FROM dbo.Sub_Plan AS sp
INNER JOIN #PlanActiveStudents AS planStudent
    ON planStudent.NFirm = sp.NFirm
   AND planStudent.FK_Plan = sp.FK_Plan
WHERE sp.NFirm = @NFirm
  AND sp.FK_Plan = @PrK_Plan
  AND ISNULL(sp.IsExt, 0) <> 55
  AND
  (
      sp.Sub_Plan_Num = 0
      OR planStudent.Physical_Sub_Plan_ID = sp.PrK_Sub_Plan
      OR EXISTS
      (
          SELECT 1
          FROM dbo.Entrant_Subplan AS entrantSubPlan
          WHERE entrantSubPlan.NFirm = planStudent.NFirm
            AND entrantSubPlan.FK_Entrant = planStudent.PrK_Entrant
            AND entrantSubPlan.FK_Sub_Plan = sp.PrK_Sub_Plan
      )
  )
OPTION (RECOMPILE);

;WITH StudentActivity AS
(
    SELECT
        membership.NFirm,
        membership.PrK_Sub_Plan,
        COUNT(DISTINCT membership.PrK_Entrant) AS Active_Students
    FROM #StudentSubplans AS membership
    GROUP BY
        membership.NFirm,
        membership.PrK_Sub_Plan
),
GroupMembership AS
(
    SELECT DISTINCT
        membership.NFirm,
        membership.PrK_Sub_Plan,
        membership.PrK_Group_Stud,
        membership.Owner_Group
    FROM #StudentSubplans AS membership
),
GroupActivity AS
(
    SELECT
        membership.NFirm,
        membership.PrK_Sub_Plan,
        COUNT(*) AS Active_Groups
    FROM GroupMembership AS membership
    GROUP BY
        membership.NFirm,
        membership.PrK_Sub_Plan
),
SpecialtyInfo AS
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
       AND ISNULL(plan_sp.IsExt, 0) <> 55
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
    FROM #PlanActiveStudents AS planStudent
    INNER JOIN dbo.Entrant_Subplan AS esp
        ON esp.NFirm = planStudent.NFirm
       AND esp.FK_Entrant = planStudent.PrK_Entrant
    INNER JOIN dbo.Sub_Plan AS individual_sp
        ON individual_sp.NFirm = esp.NFirm
       AND individual_sp.PrK_Sub_Plan = esp.FK_Sub_Plan
       AND individual_sp.FK_Plan = @PrK_Plan
       AND ISNULL(individual_sp.IsExt, 0) <> 55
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

    ISNULL(ga.Active_Groups, 0) AS Active_Groups,
    ISNULL(sa.Active_Students, 0) AS Active_Students,

    ISNULL(ii.Individual_Students, 0) AS Individual_Students
FROM dbo.Sub_Plan AS sp
LEFT JOIN StudentActivity AS sa
    ON sa.NFirm = sp.NFirm
   AND sa.PrK_Sub_Plan = sp.PrK_Sub_Plan
LEFT JOIN GroupActivity AS ga
    ON ga.NFirm = sp.NFirm
   AND ga.PrK_Sub_Plan = sp.PrK_Sub_Plan
LEFT JOIN SpecialtyInfo AS si
    ON si.NFirm = sp.NFirm
   AND si.FK_Sub_Plan = sp.PrK_Sub_Plan
   AND si.rn = 1
LEFT JOIN IndividualInfo AS ii
    ON ii.NFirm = sp.NFirm
   AND ii.FK_Sub_Plan = sp.PrK_Sub_Plan
WHERE sp.NFirm = @NFirm
  AND sp.FK_Plan = @PrK_Plan
  AND ISNULL(sp.IsExt, 0) <> 55
ORDER BY
    sp.Sub_Plan_Num,
    sp.PrK_Sub_Plan
OPTION (RECOMPILE);
