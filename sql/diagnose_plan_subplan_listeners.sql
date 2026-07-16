/*
  Diagnostic for subplan listeners.
  Defaults requested for plan 866 and admission year 2024.
*/
SET NOCOUNT ON;

DECLARE @nfirm INT = 5;
DECLARE @educ_plan_id INT = 866;
DECLARE @year_enter INT = 2024;

;WITH LastStatus AS
(
    SELECT
        statusRow.NFirm,
        statusRow.FK_Entrant,
        statusRow.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY statusRow.NFirm, statusRow.FK_Entrant
            ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS statusRow
    WHERE statusRow.NFirm = @nfirm
),
PlanActiveStudents AS
(
    SELECT DISTINCT
        studentGroup.PrK_Group_Stud AS group_id,
        studentGroup.Owner AS group_owner,
        studentGroup.FK_Sub_Plan AS physical_sub_plan_id,
        entrant.PrK_Entrant AS student_id
    FROM dbo.Plan_Year_Enter AS planYear
    INNER JOIN dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = planYear.NFirm
       AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN LastStatus AS lastStatus
        ON lastStatus.NFirm = entrant.NFirm
       AND lastStatus.FK_Entrant = entrant.PrK_Entrant
       AND lastStatus.rn = 1
       AND lastStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
    WHERE planYear.NFirm = @nfirm
      AND planYear.FK_Plan = @educ_plan_id
      AND planYear.Year_Enter = @year_enter
),
Membership AS
(
    SELECT
        subPlan.PrK_Sub_Plan AS sub_plan_id,
        subPlan.Sub_Plan_Num AS sub_plan_num,
        LTRIM(RTRIM(subPlan.Sub_Plan_Name)) AS sub_plan_name,
        planStudent.group_id,
        planStudent.group_owner,
        planStudent.student_id,
        CONVERT(bit, CASE
            WHEN subPlan.Sub_Plan_Num = 0
              OR planStudent.physical_sub_plan_id = subPlan.PrK_Sub_Plan
            THEN 1 ELSE 0
        END) AS via_direct_group,
        CONVERT(bit, CASE WHEN EXISTS
        (
            SELECT 1
            FROM dbo.Entrant_Subplan AS entrantSubPlan
            WHERE entrantSubPlan.Nfirm = @nfirm
              AND entrantSubPlan.FK_Entrant = planStudent.student_id
              AND entrantSubPlan.FK_Sub_Plan = subPlan.PrK_Sub_Plan
        ) THEN 1 ELSE 0 END) AS via_entrant_subplan
    FROM dbo.Sub_Plan AS subPlan
    CROSS JOIN PlanActiveStudents AS planStudent
    WHERE subPlan.NFirm = @nfirm
      AND subPlan.FK_Plan = @educ_plan_id
      AND ISNULL(subPlan.IsExt, 0) <> 55
),
Listeners AS
(
    SELECT *
    FROM Membership
    WHERE sub_plan_num = 0
       OR via_direct_group = 1
       OR via_entrant_subplan = 1
),
ListenerCounts AS
(
    SELECT
        listener.sub_plan_id,
        COUNT(DISTINCT listener.group_id) AS target_group_count,
        COUNT(DISTINCT listener.student_id) AS target_student_count,
        COUNT(DISTINCT CASE WHEN listener.via_direct_group = 1 THEN listener.student_id END) AS direct_group_student_count,
        COUNT(DISTINCT CASE WHEN listener.via_entrant_subplan = 1 THEN listener.student_id END) AS entrant_subplan_student_count,
        COUNT(DISTINCT CASE
            WHEN listener.via_direct_group = 1 AND listener.via_entrant_subplan = 1
            THEN listener.student_id
        END) AS both_sources_student_count
    FROM Listeners AS listener
    GROUP BY listener.sub_plan_id
)
SELECT
    subPlan.PrK_Sub_Plan AS sub_plan_id,
    subPlan.Sub_Plan_Num AS sub_plan_num,
    LTRIM(RTRIM(subPlan.Sub_Plan_Name)) AS sub_plan_name,
    ISNULL(listenerCounts.target_group_count, 0) AS target_group_count,
    ISNULL(listenerCounts.target_student_count, 0) AS target_student_count,
    ISNULL(listenerCounts.direct_group_student_count, 0) AS direct_group_student_count,
    ISNULL(listenerCounts.entrant_subplan_student_count, 0) AS entrant_subplan_student_count,
    ISNULL(listenerCounts.both_sources_student_count, 0) AS both_sources_student_count
FROM dbo.Sub_Plan AS subPlan
LEFT JOIN ListenerCounts AS listenerCounts
    ON listenerCounts.sub_plan_id = subPlan.PrK_Sub_Plan
WHERE subPlan.NFirm = @nfirm
  AND subPlan.FK_Plan = @educ_plan_id
  AND ISNULL(subPlan.IsExt, 0) <> 55
ORDER BY subPlan.Sub_Plan_Num, subPlan.PrK_Sub_Plan;
