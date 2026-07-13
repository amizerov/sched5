SET NOCOUNT ON;

/*
  Student groups for selecting a series audience.

  The subject is intentionally not used here.
  Available groups are defined by NFirm + Plan_ID + Sub_Plan_ID + Year_Enter.

  Business rule:
  - subplan No. 0 contains common disciplines, therefore all groups of the
    selected plan are available, including groups assigned to other subplans;
  - a non-zero subplan contains only groups explicitly assigned to it.

  Returned metadata:
  - speciality / direction is taken primarily from active students:
      Entrant.FK_Spec -> Spec -> Name_Spec
  - specialization / profile is taken primarily from active students:
      Entrant.FK_Special -> Specialist -> Name_Special

  If a group has no active students, fallback is taken from the subplan:
      Sub_Plan_Spec -> Spec -> Name_Spec
      Special_Sub_Plan -> Specialist -> Name_Special
*/

DECLARE
    @Nfirm       INT = @p_nfirm,
    @Plan_ID     INT = @p_plan_id,
    @Sub_Plan_ID INT = @p_sub_plan_id,
    @Year_Enter  INT = @p_year_enter,
    @OnlyActive  BIT = @p_only_active;

;WITH SelectedSubPlan AS (
    SELECT
        sp.NFirm,
        sp.FK_Plan,
        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Num
    FROM dbo.Sub_Plan sp
    WHERE sp.NFirm = @Nfirm
      AND sp.FK_Plan = @Plan_ID
      AND sp.PrK_Sub_Plan = @Sub_Plan_ID
),
LatestStatus AS (
    SELECT
        s.NFirm,
        s.FK_Entrant,
        s.FK_Status_Type,
        ROW_NUMBER() OVER (
            PARTITION BY s.NFirm, s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
        ) AS rn
    FROM dbo.Status s
    WHERE s.NFirm = @Nfirm
),
ActiveEntrants AS (
    SELECT
        ls.NFirm,
        ls.FK_Entrant
    FROM LatestStatus ls
    WHERE ls.rn = 1
      AND ls.FK_Status_Type IN (1,2,3,4,5,9)
),
CandidateGroups AS (
    SELECT
        ep.PrK_Plan AS Plan_ID,
        ep.Name_Plan AS Plan_Name,
        gs.FK_Sub_Plan AS Sub_Plan_ID,
        sp.Sub_Plan_Name,
        sp.Sub_Plan_Num,
        gs.PrK_Group_Stud AS Group_ID,
        gs.Owner,
        gs.Group_Name,
        pye.Year_Enter
    FROM dbo.Group_Stud gs
    JOIN dbo.Plan_Year_Enter pye
      ON pye.NFirm = gs.NFirm
     AND pye.PrK_Plan_Year = gs.FK_Plan_Year
    JOIN dbo.Educ_Plan ep
      ON ep.NFirm = pye.NFirm
     AND ep.PrK_Plan = pye.FK_Plan
    LEFT JOIN dbo.Sub_Plan sp
      ON sp.NFirm = gs.NFirm
     AND sp.PrK_Sub_Plan = gs.FK_Sub_Plan
     AND sp.FK_Plan = pye.FK_Plan
    CROSS JOIN SelectedSubPlan selected_sp
    WHERE gs.NFirm = @Nfirm
      AND pye.FK_Plan = @Plan_ID
      AND pye.Year_Enter = @Year_Enter
      AND (
            selected_sp.Sub_Plan_Num = 0
            OR gs.FK_Sub_Plan = selected_sp.PrK_Sub_Plan
          )
),
GroupStudentFacts AS (
    SELECT
        cg.Group_ID,
        cg.Owner,
        en.PrK_Entrant,

        en.FK_Spec AS Speciality_ID,
        ns.Name_Spec AS Speciality_Name,

        en.FK_Special AS Specialization_ID,
        nsp.Name_Special AS Specialization_Name
    FROM CandidateGroups cg
    JOIN dbo.Entrant en
      ON en.Nfirm = @Nfirm
     AND en.FK_Group_Stud = cg.Group_ID
     AND en.Owner_Group = cg.Owner
    JOIN ActiveEntrants ae
      ON ae.NFirm = en.NFirm
     AND ae.FK_Entrant = en.PrK_Entrant
    LEFT JOIN dbo.Spec spec
      ON spec.PrK_Spec = en.FK_Spec
    LEFT JOIN dbo.Name_Spec ns
      ON ns.PrK_Name_Spec = spec.Fk_Name_Spec
    LEFT JOIN dbo.Specialist specialist
      ON specialist.PrK_Special = en.FK_Special
    LEFT JOIN dbo.Name_Special nsp
      ON nsp.PrK_Name_Special = specialist.Fk_Name_Special
),
GroupStudentAgg AS (
    SELECT
        gsf.Group_ID,
        gsf.Owner,

        COUNT(DISTINCT gsf.PrK_Entrant) AS Active_Students,

        COUNT(DISTINCT CASE
            WHEN gsf.Speciality_ID IS NOT NULL THEN gsf.Speciality_ID
        END) AS Speciality_Count,

        MAX(gsf.Speciality_Name) AS Single_Speciality_Name,

        COUNT(DISTINCT CASE
            WHEN gsf.Specialization_ID IS NOT NULL THEN gsf.Specialization_ID
        END) AS Specialization_Count,

        MAX(gsf.Specialization_Name) AS Single_Specialization_Name
    FROM GroupStudentFacts gsf
    GROUP BY
        gsf.Group_ID,
        gsf.Owner
),
SubPlanSpecialityAgg AS (
    SELECT
        sps.FK_Sub_Plan AS Sub_Plan_ID,

        COUNT(DISTINCT sps.FK_Spec) AS Speciality_Count,
        MAX(ns.Name_Spec) AS Single_Speciality_Name
    FROM dbo.Sub_Plan_Spec sps
    JOIN dbo.Spec spec
      ON spec.PrK_Spec = sps.FK_Spec
    JOIN dbo.Name_Spec ns
      ON ns.PrK_Name_Spec = spec.Fk_Name_Spec
    WHERE sps.Nfirm = @Nfirm
    GROUP BY
        sps.FK_Sub_Plan
),
SubPlanSpecializationAgg AS (
    SELECT
        ssp.FK_Sub_Plan AS Sub_Plan_ID,

        COUNT(DISTINCT ssp.FK_Special) AS Specialization_Count,
        MAX(nsp.Name_Special) AS Single_Specialization_Name
    FROM dbo.Special_Sub_Plan ssp
    JOIN dbo.Specialist specialist
      ON specialist.PrK_Special = ssp.FK_Special
    JOIN dbo.Name_Special nsp
      ON nsp.PrK_Name_Special = specialist.Fk_Name_Special
    WHERE ssp.Nfirm = @Nfirm
    GROUP BY
        ssp.FK_Sub_Plan
)
SELECT
    cg.Plan_ID,
    cg.Plan_Name,
    cg.Sub_Plan_ID,
    cg.Sub_Plan_Name,
    cg.Sub_Plan_Num,
    cg.Group_ID,
    cg.Group_Name,
    cg.Year_Enter,

    CAST(NULL AS INT) AS Num_Term,

    ISNULL(gsa.Active_Students, 0) AS Active_Students,

    CASE
        WHEN ISNULL(gsa.Speciality_Count, 0) > 0
            THEN gsa.Speciality_Count
        ELSE ISNULL(spsa.Speciality_Count, 0)
    END AS Speciality_Count,

    CASE
        WHEN ISNULL(gsa.Speciality_Count, 0) > 1
            THEN N'Несколько: ' + CONVERT(NVARCHAR(10), gsa.Speciality_Count)
        WHEN ISNULL(gsa.Speciality_Count, 0) = 1
            THEN ISNULL(gsa.Single_Speciality_Name, N'—')
        WHEN ISNULL(spsa.Speciality_Count, 0) > 1
            THEN N'Несколько: ' + CONVERT(NVARCHAR(10), spsa.Speciality_Count)
        WHEN ISNULL(spsa.Speciality_Count, 0) = 1
            THEN ISNULL(spsa.Single_Speciality_Name, N'—')
        ELSE N'—'
    END AS Speciality_Name,

    CASE
        WHEN ISNULL(gsa.Specialization_Count, 0) > 0
            THEN gsa.Specialization_Count
        ELSE ISNULL(spspa.Specialization_Count, 0)
    END AS Specialization_Count,

    CASE
        WHEN ISNULL(gsa.Specialization_Count, 0) > 1
            THEN N'Несколько: ' + CONVERT(NVARCHAR(10), gsa.Specialization_Count)
        WHEN ISNULL(gsa.Specialization_Count, 0) = 1
            THEN ISNULL(gsa.Single_Specialization_Name, N'—')
        WHEN ISNULL(spspa.Specialization_Count, 0) > 1
            THEN N'Несколько: ' + CONVERT(NVARCHAR(10), spspa.Specialization_Count)
        WHEN ISNULL(spspa.Specialization_Count, 0) = 1
            THEN ISNULL(spspa.Single_Specialization_Name, N'—')
        ELSE N'—'
    END AS Specialization_Name,

    N'АИС Студент, Group_Stud #' + CONVERT(NVARCHAR(20), cg.Group_ID) AS Source_Label
FROM CandidateGroups cg
LEFT JOIN GroupStudentAgg gsa
  ON gsa.Group_ID = cg.Group_ID
 AND gsa.Owner = cg.Owner
LEFT JOIN SubPlanSpecialityAgg spsa
  ON spsa.Sub_Plan_ID = cg.Sub_Plan_ID
LEFT JOIN SubPlanSpecializationAgg spspa
  ON spspa.Sub_Plan_ID = cg.Sub_Plan_ID
WHERE
    @OnlyActive = 0
    OR ISNULL(gsa.Active_Students, 0) > 0
ORDER BY
    CASE
        WHEN LEN(LTRIM(RTRIM(cg.Group_Name))) BETWEEN 1 AND 10
         AND PATINDEX(N'%[^0-9]%', LTRIM(RTRIM(cg.Group_Name))) = 0
            THEN 0
        ELSE 1
    END,
    CASE
        WHEN LEN(LTRIM(RTRIM(cg.Group_Name))) BETWEEN 1 AND 10
         AND PATINDEX(N'%[^0-9]%', LTRIM(RTRIM(cg.Group_Name))) = 0
            THEN CAST(LTRIM(RTRIM(cg.Group_Name)) AS INT)
        ELSE NULL
    END,
    cg.Group_Name;
