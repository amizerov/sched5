/*
  Student groups for selecting a series audience.

  The subject is intentionally not used here. Available groups are defined by
  the student-flow context: faculty, plan, subplan, enrollment year and active
  student status.

  @Year_Enter is the enrollment year, not the academic year.
  For term 3 in academic year 2025-2026:
  yearEnter = 2025 - floor((3 - 1) / 2) = 2024.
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
      AND sp.PrK_Sub_Plan = @Sub_Plan_ID
),
LatestStatus AS (
    SELECT
        s.FK_Entrant,
        s.NFirm,
        s.FK_Status_Type,
        ROW_NUMBER() OVER (
            PARTITION BY s.FK_Entrant
            ORDER BY s.Status_Date DESC, s.PrK_Status DESC
        ) AS rn
    FROM dbo.Status s
    WHERE s.NFirm = @Nfirm
),
CandidateGroups AS (
    SELECT
        ep.PrK_Plan AS Plan_ID,
        ep.Name_Plan AS Plan_Name,
        gs.FK_Sub_Plan AS Sub_Plan_ID,
        sp.Sub_Plan_Name,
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
    JOIN dbo.Sub_Plan sp
      ON sp.NFirm = gs.NFirm
     AND sp.PrK_Sub_Plan = gs.FK_Sub_Plan
    CROSS JOIN SelectedSubPlan ssp
    WHERE gs.NFirm = @Nfirm
      AND pye.FK_Plan = @Plan_ID
      AND pye.Year_Enter = @Year_Enter
      AND (
            ssp.Sub_Plan_Num = 0
            OR gs.FK_Sub_Plan = @Sub_Plan_ID
          )
)
SELECT
    cg.Plan_ID,
    cg.Plan_Name,
    cg.Sub_Plan_ID,
    cg.Sub_Plan_Name,
    cg.Group_ID,
    cg.Group_Name,
    cg.Year_Enter,
    CAST(NULL AS INT) AS Num_Term,
    COUNT(DISTINCT CASE
        WHEN ls.FK_Status_Type IN (1,2,3,4,5,9)
        THEN en.PrK_Entrant
    END) AS Active_Students
FROM CandidateGroups cg
LEFT JOIN dbo.Entrant en
  ON en.Nfirm = @Nfirm
 AND en.FK_Group_Stud = cg.Group_ID
 AND en.Owner_Group = cg.Owner
LEFT JOIN LatestStatus ls
  ON ls.FK_Entrant = en.PrK_Entrant
 AND ls.rn = 1
GROUP BY
    cg.Plan_ID,
    cg.Plan_Name,
    cg.Sub_Plan_ID,
    cg.Sub_Plan_Name,
    cg.Group_ID,
    cg.Group_Name,
    cg.Year_Enter
HAVING
    @OnlyActive = 0
    OR COUNT(DISTINCT CASE
        WHEN ls.FK_Status_Type IN (1,2,3,4,5,9)
        THEN en.PrK_Entrant
    END) > 0
ORDER BY
    cg.Group_Name;
