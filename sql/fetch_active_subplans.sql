SET NOCOUNT ON;

;WITH LastStatus AS
(
    SELECT
        s.FK_Entrant,
        s.NFirm,
        s.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY s.FK_Entrant, s.NFirm
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
        ) AS rn
    FROM dbo.Status s
),

ActiveEntrants AS
(
    SELECT
        FK_Entrant,
        NFirm
    FROM LastStatus
    WHERE rn = 1
      AND FK_Status_Type IN (1, 2, 3, 4, 5, 9)
),

PlanActive AS
(
    SELECT
        pye.FK_Plan,
        pye.NFirm,
        COUNT(DISTINCT gs.PrK_Group_Stud) AS Active_Groups,
        COUNT(DISTINCT en.PrK_Entrant) AS Active_Students
    FROM dbo.Plan_Year_Enter pye

    JOIN dbo.Group_Stud gs
      ON gs.FK_Plan_Year = pye.PrK_Plan_Year
     AND gs.NFirm = pye.NFirm

    JOIN dbo.Entrant en
      ON en.FK_Group_Stud = gs.PrK_Group_Stud
     AND en.NFirm = gs.NFirm
     AND en.Owner_Group = gs.Owner

    JOIN ActiveEntrants ae
      ON ae.FK_Entrant = en.PrK_Entrant
     AND ae.NFirm = en.NFirm

    WHERE pye.FK_Plan = @PrK_Plan
      AND pye.Year_Enter = @YearEnter

    GROUP BY
        pye.FK_Plan,
        pye.NFirm
),

SubPlanActive AS
(
    SELECT
        sp.FK_Plan,
        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Name,
        sp.Sub_Plan_Num,
        sp.NFirm,
        COUNT(DISTINCT gs.PrK_Group_Stud) AS Active_Groups,
        COUNT(DISTINCT en.PrK_Entrant) AS Active_Students
    FROM dbo.Sub_Plan sp

    JOIN dbo.Group_Stud gs
      ON gs.FK_Sub_Plan = sp.PrK_Sub_Plan
     AND gs.NFirm = sp.NFirm

    JOIN dbo.Plan_Year_Enter pye
      ON pye.PrK_Plan_Year = gs.FK_Plan_Year
     AND pye.NFirm = gs.NFirm
     AND pye.FK_Plan = sp.FK_Plan

    JOIN dbo.Entrant en
      ON en.FK_Group_Stud = gs.PrK_Group_Stud
     AND en.NFirm = gs.NFirm
     AND en.Owner_Group = gs.Owner

    JOIN ActiveEntrants ae
      ON ae.FK_Entrant = en.PrK_Entrant
     AND ae.NFirm = en.NFirm

    WHERE sp.FK_Plan = @PrK_Plan
      AND pye.Year_Enter = @YearEnter
      AND ISNULL(sp.IsExt, 0) <> 55
      AND ISNULL(sp.Sub_Plan_Num, -1) <> 0

    GROUP BY
        sp.FK_Plan,
        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Name,
        sp.Sub_Plan_Num,
        sp.NFirm
),

RowsToReturn AS
(
    SELECT
        sp.FK_Plan,
        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Name,
        sp.Sub_Plan_Num,
        sp.NFirm,
        ISNULL(pa.Active_Groups, 0) AS Active_Groups,
        ISNULL(pa.Active_Students, 0) AS Active_Students
    FROM dbo.Sub_Plan sp

    LEFT JOIN PlanActive pa
      ON pa.FK_Plan = sp.FK_Plan
     AND pa.NFirm = sp.NFirm

    WHERE sp.FK_Plan = @PrK_Plan
      AND ISNULL(sp.Sub_Plan_Num, -1) = 0
      AND ISNULL(sp.IsExt, 0) <> 55

    UNION ALL

    SELECT
        spa.FK_Plan,
        spa.PrK_Sub_Plan,
        spa.Sub_Plan_Name,
        spa.Sub_Plan_Num,
        spa.NFirm,
        spa.Active_Groups,
        spa.Active_Students
    FROM SubPlanActive spa
)

SELECT
    r.FK_Plan AS Plan_ID,
    r.PrK_Sub_Plan AS Sub_Plan_ID,
    r.Sub_Plan_Name AS Sub_Plan_Name,
    r.Sub_Plan_Num AS Sub_Plan_Num,
    r.NFirm AS NFirm,

    ISNULL(sc.Specialty_Count, 0) AS Specialty_Count,

    sf.Specialty_ID,
    sf.Specialty_Mincod,
    sf.Specialty_OKSO,
    sf.Specialty_Type_ID,
    sf.Specialty_Type_Name,
    sf.Specialty_Name,

    r.Active_Groups,
    r.Active_Students

FROM RowsToReturn r

OUTER APPLY
(
    SELECT
        COUNT(DISTINCT sps.FK_Spec) AS Specialty_Count
    FROM dbo.Sub_Plan_Spec sps
    WHERE sps.NFirm = r.NFirm
      AND sps.FK_Sub_Plan = r.PrK_Sub_Plan
) sc

OUTER APPLY
(
    SELECT TOP 1
        spec.PrK_Spec AS Specialty_ID,
        spec.Mincod AS Specialty_Mincod,
        spec.OKSO AS Specialty_OKSO,
        spec.FK_Type_Spec AS Specialty_Type_ID,
        ts.Name_Type_Spec AS Specialty_Type_Name,
        ns.Name_Spec AS Specialty_Name
    FROM dbo.Sub_Plan_Spec sps

    INNER JOIN dbo.Spec spec
        ON spec.PrK_Spec = sps.FK_Spec

    LEFT JOIN dbo.Name_Spec ns
        ON ns.PrK_Name_Spec = spec.FK_Name_Spec

    LEFT JOIN dbo.Type_Spec ts
        ON ts.PrK_Type_Spec = spec.FK_Type_Spec

    WHERE sps.NFirm = r.NFirm
      AND sps.FK_Sub_Plan = r.PrK_Sub_Plan

    ORDER BY
        spec.PrK_Spec
) sf

ORDER BY
    r.Sub_Plan_Num,
    r.PrK_Sub_Plan;
