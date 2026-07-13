/*
  Individually assigned students for the audience participant editor.

  This query intentionally does not include all students of groups belonging
  to the selected plan/subplan. The only eligibility source for this list is
  an explicit Entrant_Subplan row for the selected subplan.
*/

DECLARE
    @Nfirm      INT = @p_nfirm,
    @SubPlan_ID INT = @p_sub_plan_id;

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
SELECT DISTINCT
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
    esp.FK_Sub_Plan AS personal_sub_plan_id,
    sp.FK_Plan AS personal_plan_id,
    sp.Sub_Plan_Num AS personal_sub_plan_num,
    LTRIM(RTRIM(sp.Sub_Plan_Name)) AS personal_sub_plan_name
FROM dbo.Entrant_Subplan esp
JOIN dbo.Entrant en
  ON en.NFirm = esp.NFirm
 AND en.PrK_Entrant = esp.FK_Entrant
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
JOIN dbo.Sub_Plan sp
  ON sp.NFirm = esp.NFirm
 AND sp.PrK_Sub_Plan = esp.FK_Sub_Plan
WHERE esp.NFirm = @Nfirm
  AND esp.FK_Sub_Plan = @SubPlan_ID
ORDER BY full_name, studies_num, student_id;
