/*
  Detailed group/student membership for plan-flow coverage and audience matching.
  This query does not determine plan disciplines, Comp_Term rows or activity loads.
*/
DECLARE @nfirm int = 1;
DECLARE @educ_plan_id int = 671;
DECLARE @year_enter int = 2026;

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

;WITH LastStatus AS
(
    SELECT
        statusRow.FK_Entrant,
        statusRow.NFirm,
        statusRow.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY statusRow.NFirm, statusRow.FK_Entrant
            ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS statusRow
    WHERE statusRow.NFirm = @nfirm
),
ActiveEntrants AS
(
    SELECT FK_Entrant, NFirm
    FROM LastStatus
    WHERE rn = 1
      AND FK_Status_Type IN (1, 2, 3, 4, 5, 9)
),
PlanActiveStudents AS
(
    SELECT DISTINCT
        studentGroup.PrK_Group_Stud AS group_id,
        studentGroup.Owner AS group_owner,
        studentGroup.FK_Sub_Plan AS physical_sub_plan_id,
        LTRIM(RTRIM(studentGroup.Group_Name)) AS group_name,
        entrant.PrK_Entrant AS student_id
    FROM dbo.Plan_Year_Enter AS pye
    INNER JOIN dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = pye.NFirm
       AND studentGroup.FK_Plan_Year = pye.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN ActiveEntrants AS activeEntrant
        ON activeEntrant.NFirm = entrant.NFirm
       AND activeEntrant.FK_Entrant = entrant.PrK_Entrant
    WHERE pye.NFirm = @nfirm
      AND pye.FK_Plan = @educ_plan_id
      AND pye.Year_Enter = @year_enter
),
SubPlanListeners AS
(
    SELECT DISTINCT
        subPlan.PrK_Sub_Plan AS sub_plan_id,
        planStudent.group_id,
        planStudent.group_owner,
        planStudent.group_name,
        planStudent.student_id
    FROM dbo.Sub_Plan AS subPlan
    CROSS JOIN PlanActiveStudents AS planStudent
    WHERE subPlan.NFirm = @nfirm
      AND subPlan.FK_Plan = @educ_plan_id
      AND ISNULL(subPlan.IsExt, 0) <> 55
      AND
      (
          subPlan.Sub_Plan_Num = 0
          OR
          (
              subPlan.Sub_Plan_Num <> 0
              AND
              (
                  planStudent.physical_sub_plan_id = subPlan.PrK_Sub_Plan
                  OR EXISTS
                  (
                      SELECT 1
                      FROM dbo.Entrant_Subplan AS entrantSubPlan
                      WHERE entrantSubPlan.Nfirm = @nfirm
                        AND entrantSubPlan.FK_Entrant = planStudent.student_id
                        AND entrantSubPlan.FK_Sub_Plan = subPlan.PrK_Sub_Plan
                  )
              )
          )
      )
)
SELECT
    listener.group_id,
    listener.group_owner,
    listener.sub_plan_id,
    listener.group_name,
    listener.student_id
FROM SubPlanListeners AS listener
ORDER BY
    listener.sub_plan_id,
    listener.group_name,
    listener.group_id,
    listener.student_id;

SELECT TOP (1)
    LTRIM(RTRIM(planRow.Name_Plan)) AS educ_plan_name
FROM dbo.Educ_Plan AS planRow
WHERE planRow.NFirm = @nfirm
  AND planRow.PrK_Plan = @educ_plan_id;

/* Нормативный резерв по группам набора, независимо от персонального контингента. */
SELECT DISTINCT
    subPlan.PrK_Sub_Plan AS sub_plan_id,
    studentGroup.PrK_Group_Stud AS group_id,
    studentGroup.Owner AS group_owner,
    LTRIM(RTRIM(studentGroup.Group_Name)) AS group_name
FROM dbo.Plan_Year_Enter AS pye
INNER JOIN dbo.Group_Stud AS studentGroup
    ON studentGroup.NFirm = pye.NFirm
   AND studentGroup.FK_Plan_Year = pye.PrK_Plan_Year
INNER JOIN dbo.Sub_Plan AS subPlan
    ON subPlan.NFirm = pye.NFirm
   AND subPlan.FK_Plan = pye.FK_Plan
   AND (subPlan.Sub_Plan_Num = 0 OR subPlan.PrK_Sub_Plan = studentGroup.FK_Sub_Plan)
WHERE pye.NFirm = @nfirm
  AND pye.FK_Plan = @educ_plan_id
  AND pye.Year_Enter = @year_enter
  AND ISNULL(subPlan.IsExt, 0) <> 55;
