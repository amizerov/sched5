/*
  Active students of the selected educational plan for the audience editor.

  Plan membership is resolved both through the current academic group
  (Entrant -> Group_Stud -> Plan_Year_Enter) and through a personal subplan
  (Entrant_Subplan -> Sub_Plan). The admission year narrows the cohort.
*/

DECLARE
    @Nfirm     INT = @p_nfirm,
    @Plan_ID   INT = @p_plan_id,
    @YearEnter INT = @p_year_enter;

;WITH LatestStatus AS (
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
)
SELECT
    en.NFirm,
    en.PrK_Entrant AS student_id,
    en.FK_Person AS person_id,
    LTRIM(RTRIM(en.Studies_Num)) AS studies_num,
    NULLIF(LTRIM(RTRIM(CONCAT(
        LTRIM(RTRIM(ISNULL(p.Family, N''))), N' ',
        LTRIM(RTRIM(ISNULL(p.First_Name, N''))), N' ',
        LTRIM(RTRIM(ISNULL(p.Second_Name, N'')))
    ))), N'') AS full_name,
    gs.PrK_Group_Stud AS group_id,
    gs.Owner AS group_owner,
    LTRIM(RTRIM(gs.Group_Name)) AS group_name,
    personal_subplan.PrK_Sub_Plan AS personal_sub_plan_id,
    personal_subplan.FK_Plan AS personal_plan_id,
    personal_subplan.Sub_Plan_Num AS personal_sub_plan_num,
    LTRIM(RTRIM(personal_subplan.Sub_Plan_Name)) AS personal_sub_plan_name
FROM dbo.Entrant en
JOIN LatestStatus ls
  ON ls.NFirm = en.NFirm
 AND ls.FK_Entrant = en.PrK_Entrant
 AND ls.rn = 1
 AND ls.FK_Status_Type IN (1,2,3,4,5,9)
LEFT JOIN dbo.Person p
  ON p.PrK_Person = en.FK_Person
LEFT JOIN dbo.Group_Stud gs
  ON gs.NFirm = en.NFirm
 AND gs.PrK_Group_Stud = en.FK_Group_Stud
 AND gs.Owner = en.Owner_Group
LEFT JOIN dbo.Plan_Year_Enter plan_year
  ON plan_year.Nfirm = gs.Nfirm
 AND plan_year.PrK_Plan_Year = gs.FK_Plan_Year
OUTER APPLY
(
    SELECT TOP 1
        subplan.PrK_Sub_Plan,
        subplan.FK_Plan,
        subplan.Sub_Plan_Num,
        subplan.Sub_Plan_Name
    FROM dbo.Entrant_Subplan entrant_subplan
    JOIN dbo.Sub_Plan subplan
      ON subplan.NFirm = entrant_subplan.Nfirm
     AND subplan.PrK_Sub_Plan = entrant_subplan.FK_Sub_Plan
    WHERE entrant_subplan.Nfirm = en.Nfirm
      AND entrant_subplan.FK_Entrant = en.PrK_Entrant
      AND subplan.FK_Plan = @Plan_ID
    ORDER BY
        CASE WHEN subplan.Sub_Plan_Num = 0 THEN 0 ELSE 1 END,
        subplan.Sub_Plan_Num,
        subplan.PrK_Sub_Plan
) personal_subplan
WHERE en.Nfirm = @Nfirm
  AND (@YearEnter IS NULL OR plan_year.Year_Enter = @YearEnter)
  AND
  (
      plan_year.FK_Plan = @Plan_ID
      OR personal_subplan.FK_Plan = @Plan_ID
  )
ORDER BY full_name, studies_num, student_id;
