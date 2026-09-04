/*
  Read-only verification of the two membership sources for ordinary subplans.
  The application does not execute this file.
*/
DECLARE @NFirm INT = 1;
DECLARE @PrK_Plan INT = 671;
DECLARE @YearEnter INT = 2026;

-- APP_QUERY_BEGIN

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
    WHERE statusRow.NFirm = @NFirm
),
ActiveEntrants AS
(
    SELECT NFirm, FK_Entrant
    FROM LastStatus
    WHERE rn = 1
      AND FK_Status_Type IN (1, 2, 3, 4, 5, 9)
),
PlanActiveStudents AS
(
    SELECT DISTINCT
        studentGroup.NFirm,
        studentGroup.PrK_Group_Stud,
        studentGroup.Owner AS Owner_Group,
        studentGroup.FK_Sub_Plan AS Physical_Sub_Plan_ID,
        entrant.PrK_Entrant
    FROM dbo.Plan_Year_Enter AS planYear
    INNER JOIN dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = planYear.NFirm
       AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN ActiveEntrants AS activeEntrant
        ON activeEntrant.NFirm = entrant.NFirm
       AND activeEntrant.FK_Entrant = entrant.PrK_Entrant
    WHERE planYear.NFirm = @NFirm
      AND planYear.FK_Plan = @PrK_Plan
      AND planYear.Year_Enter = @YearEnter
),
MembershipSources AS
(
    SELECT DISTINCT
        subPlan.PrK_Sub_Plan,
        planStudent.PrK_Entrant,
        planStudent.PrK_Group_Stud,
        planStudent.Owner_Group,
        CASE
            WHEN planStudent.Physical_Sub_Plan_ID = subPlan.PrK_Sub_Plan THEN 1
            ELSE 0
        END AS Has_Physical_Link,
        CASE
            WHEN entrantSubPlan.FK_Entrant IS NOT NULL THEN 1
            ELSE 0
        END AS Has_Entrant_Link
    FROM dbo.Sub_Plan AS subPlan
    CROSS JOIN PlanActiveStudents AS planStudent
    OUTER APPLY
    (
        SELECT TOP (1)
            link.FK_Entrant
        FROM dbo.Entrant_Subplan AS link
        WHERE link.NFirm = planStudent.NFirm
          AND link.FK_Entrant = planStudent.PrK_Entrant
          AND link.FK_Sub_Plan = subPlan.PrK_Sub_Plan
    ) AS entrantSubPlan
    WHERE subPlan.NFirm = @NFirm
      AND subPlan.FK_Plan = @PrK_Plan
      AND subPlan.Sub_Plan_Num <> 0
      AND ISNULL(subPlan.IsExt, 0) <> 55
      AND
      (
          planStudent.Physical_Sub_Plan_ID = subPlan.PrK_Sub_Plan
          OR entrantSubPlan.FK_Entrant IS NOT NULL
      )
),
GroupMembership AS
(
    SELECT DISTINCT
        membership.PrK_Sub_Plan,
        membership.PrK_Group_Stud,
        membership.Owner_Group
    FROM MembershipSources AS membership
),
GroupCounts AS
(
    SELECT
        groupMembership.PrK_Sub_Plan,
        COUNT(*) AS Canonical_Groups
    FROM GroupMembership AS groupMembership
    GROUP BY groupMembership.PrK_Sub_Plan
)
SELECT
    subPlan.PrK_Sub_Plan AS Sub_Plan_ID,
    COUNT(DISTINCT CASE WHEN membership.Has_Physical_Link = 1 THEN membership.PrK_Entrant END) AS Physical_Students,
    COUNT(DISTINCT CASE WHEN membership.Has_Entrant_Link = 1 THEN membership.PrK_Entrant END) AS Entrant_Subplan_Students,
    COUNT(DISTINCT CASE
        WHEN membership.Has_Physical_Link = 1 AND membership.Has_Entrant_Link = 1
            THEN membership.PrK_Entrant
        END) AS Students_With_Both_Links,
    COUNT(DISTINCT membership.PrK_Entrant) AS Canonical_Students,
    ISNULL(groupCounts.Canonical_Groups, 0) AS Canonical_Groups
FROM dbo.Sub_Plan AS subPlan
LEFT JOIN MembershipSources AS membership
    ON membership.PrK_Sub_Plan = subPlan.PrK_Sub_Plan
LEFT JOIN GroupCounts AS groupCounts
    ON groupCounts.PrK_Sub_Plan = subPlan.PrK_Sub_Plan
WHERE subPlan.NFirm = @NFirm
  AND subPlan.FK_Plan = @PrK_Plan
  AND subPlan.Sub_Plan_Num <> 0
  AND ISNULL(subPlan.IsExt, 0) <> 55
GROUP BY
    subPlan.PrK_Sub_Plan,
    groupCounts.Canonical_Groups
ORDER BY subPlan.PrK_Sub_Plan;
