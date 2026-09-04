SET NOCOUNT ON;

-- TEST_PARAMS_BEGIN
DECLARE @NFirm INT = 1, @PrK_Plan INT = 671, @Sub_Plan_ID INT = NULL;
DECLARE @AcademicYear INT = 2026, @Course INT = 1, @SemesterInCourse INT = 1;
-- TEST_PARAMS_END

DECLARE @YearEnter INT = @AcademicYear - @Course + 1;
DECLARE @NumTerm INT = 1;

SELECT
    @NumTerm = courseTerms.Term
FROM
(
    SELECT
        distinctTerms.Term,
        ROW_NUMBER() OVER (ORDER BY distinctTerms.Term) AS SemesterInCourse
    FROM
    (
        SELECT DISTINCT
            g.Term
        FROM dbo.Graph g
        WHERE g.NFirm = @NFirm
          AND g.FK_Plan = @PrK_Plan
          AND g.Course = @Course
          AND g.Term > 0
    ) distinctTerms
) courseTerms
WHERE courseTerms.SemesterInCourse = @SemesterInCourse;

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
    WHERE s.NFirm = @NFirm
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
PlanEntrants AS
(
    SELECT DISTINCT
        pye.NFirm,
        pye.FK_Plan,
        gs.PrK_Group_Stud,
        gs.Owner AS Owner_Group,
        gs.FK_Sub_Plan AS Physical_Sub_Plan_ID,
        en.PrK_Entrant
    FROM dbo.Plan_Year_Enter pye
    INNER JOIN dbo.Group_Stud gs
        ON gs.NFirm = pye.NFirm
       AND gs.FK_Plan_Year = pye.PrK_Plan_Year
    INNER JOIN dbo.Entrant en
        ON en.NFirm = gs.NFirm
       AND en.FK_Group_Stud = gs.PrK_Group_Stud
       AND en.Owner_Group = gs.Owner
    INNER JOIN ActiveEntrants ae
        ON ae.NFirm = en.NFirm
       AND ae.FK_Entrant = en.PrK_Entrant
    WHERE pye.NFirm = @NFirm
      AND pye.FK_Plan = @PrK_Plan
      AND pye.Year_Enter = @YearEnter
),
PlanStudents AS
(
    SELECT
        planEntrant.NFirm,
        planEntrant.FK_Plan,
        COUNT(DISTINCT planEntrant.PrK_Entrant) AS Student_Count
    FROM PlanEntrants AS planEntrant
    GROUP BY
        planEntrant.NFirm,
        planEntrant.FK_Plan
),
PlanGroupMembership AS
(
    SELECT DISTINCT
        planEntrant.NFirm,
        planEntrant.FK_Plan,
        planEntrant.PrK_Group_Stud,
        planEntrant.Owner_Group
    FROM PlanEntrants AS planEntrant
),
PlanGroups AS
(
    SELECT
        planGroup.NFirm,
        planGroup.FK_Plan,
        COUNT(*) AS Group_Count
    FROM PlanGroupMembership AS planGroup
    GROUP BY
        planGroup.NFirm,
        planGroup.FK_Plan
),
StudentSubplans AS
(
    SELECT DISTINCT
        planEntrant.NFirm,
        planEntrant.FK_Plan,
        subPlan.PrK_Sub_Plan,
        planEntrant.PrK_Entrant,
        planEntrant.PrK_Group_Stud,
        planEntrant.Owner_Group
    FROM PlanEntrants AS planEntrant
    INNER JOIN dbo.Sub_Plan AS subPlan
        ON subPlan.NFirm = planEntrant.NFirm
       AND subPlan.FK_Plan = planEntrant.FK_Plan
       AND subPlan.Sub_Plan_Num <> 0
       AND ISNULL(subPlan.IsExt, 0) <> 55
    WHERE planEntrant.Physical_Sub_Plan_ID = subPlan.PrK_Sub_Plan
       OR EXISTS
       (
           SELECT 1
           FROM dbo.Entrant_Subplan AS entrantSubPlan
           WHERE entrantSubPlan.NFirm = planEntrant.NFirm
             AND entrantSubPlan.FK_Entrant = planEntrant.PrK_Entrant
             AND entrantSubPlan.FK_Sub_Plan = subPlan.PrK_Sub_Plan
       )
),
SubPlanStudentCounts AS
(
    SELECT
        membership.NFirm,
        membership.FK_Plan,
        membership.PrK_Sub_Plan,
        COUNT(DISTINCT membership.PrK_Entrant) AS Student_Count
    FROM StudentSubplans AS membership
    GROUP BY
        membership.NFirm,
        membership.FK_Plan,
        membership.PrK_Sub_Plan
),
SubPlanGroupMembership AS
(
    SELECT DISTINCT
        membership.NFirm,
        membership.FK_Plan,
        membership.PrK_Sub_Plan,
        membership.PrK_Group_Stud,
        membership.Owner_Group
    FROM StudentSubplans AS membership
),
SubPlanGroupCounts AS
(
    SELECT
        membership.NFirm,
        membership.FK_Plan,
        membership.PrK_Sub_Plan,
        COUNT(*) AS Group_Count
    FROM SubPlanGroupMembership AS membership
    GROUP BY
        membership.NFirm,
        membership.FK_Plan,
        membership.PrK_Sub_Plan
),
SubPlanStudents AS
(
    SELECT
        students.NFirm,
        students.FK_Plan,
        students.PrK_Sub_Plan,
        ISNULL(groups.Group_Count, 0) AS Group_Count,
        students.Student_Count
    FROM SubPlanStudentCounts AS students
    LEFT JOIN SubPlanGroupCounts AS groups
        ON groups.NFirm = students.NFirm
       AND groups.FK_Plan = students.FK_Plan
       AND groups.PrK_Sub_Plan = students.PrK_Sub_Plan
),
Components AS
(
    SELECT
        ct.PrK_Comp_Term,
        ct.NFirm,
        ct.CodOrderID,
        ct.FK_Sub_Plan,
        ct.Num_Term,
        ct.Beg_Act,
        ct.End_Act,
        ct.Quan_Week,
        ct.Lect_Load,
        ct.Sem_Load,
        ct.Lab_Load,
        ct.Pract_Load,
        ct.Substitute,
        ct.Fk_Spec_Treat,

        sno.PrK_Subject_Order,
        sno.Order_Plan,
        sno.FK_Bloc,
        sno.FK_Subject_Name,
        sno.Subst AS SubjectOrderSubst,
        sno.Sup_Property AS SupProperty,

        b.Short_Name_Bloc,
        b.Name_Bloc,

        sn.Full_Subject_Name,

        sp.PrK_Sub_Plan,
        sp.Sub_Plan_Num,
        sp.Sub_Plan_Name
    FROM dbo.Comp_Term ct
    INNER JOIN dbo.Subject_Name_Order sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = @PrK_Plan
    INNER JOIN dbo.Subject_Name sn
        ON sn.NFirm = sno.Sub_NFirm
       AND sn.PrK_Subject_Name = sno.FK_Subject_Name
    LEFT JOIN dbo.Bloc b
        ON b.PrK_Bloc = sno.FK_Bloc
    INNER JOIN dbo.Sub_Plan sp
        ON sp.NFirm = ct.NFirm
       AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
       AND sp.FK_Plan = @PrK_Plan
    WHERE ct.NFirm = @NFirm
      AND ct.Num_Term = @NumTerm
      AND (@Sub_Plan_ID IS NULL OR ct.FK_Sub_Plan = @Sub_Plan_ID)
      AND ct.Beg_Act <= @YearEnter
      AND (ct.End_Act = 0 OR ct.End_Act >= @YearEnter)
      AND ISNULL(sp.IsExt, 0) <> 55
),
ComponentRows AS
(
    SELECT
        c.PrK_Comp_Term,
        c.NFirm,
        c.PrK_Subject_Order,
        c.Order_Plan,
        c.Num_Term,

        c.Short_Name_Bloc,
        c.Name_Bloc,
        c.FK_Subject_Name,
        c.Full_Subject_Name,
        c.Substitute,
        c.SubjectOrderSubst,
        c.Fk_Spec_Treat,
        c.SupProperty,

        c.PrK_Sub_Plan,
        c.Sub_Plan_Num,
        c.Sub_Plan_Name,

        v.Activity_Type,
        v.Hours_Per_Week,

        c.Quan_Week,

        CASE
            WHEN c.Quan_Week IS NULL THEN NULL
            ELSE c.Quan_Week * v.Hours_Per_Week
        END AS Total_Hours
    FROM Components c
    CROSS APPLY
    (
        VALUES
            (N'Лекция', c.Lect_Load),
            (N'Семинар', c.Sem_Load),
            (N'Лабораторная', c.Lab_Load),
            (N'Практика', c.Pract_Load)
    ) v(Activity_Type, Hours_Per_Week)
    WHERE ISNULL(v.Hours_Per_Week, 0) > 0
)
SELECT
    cr.Short_Name_Bloc AS Block_Name,
    cr.FK_Subject_Name AS Subject_ID,
    cr.PrK_Subject_Order AS PrK_Subject_Order,
    cr.PrK_Subject_Order AS Subject_Order_ID,
    cr.Full_Subject_Name AS Discipline_Name,
    cr.Full_Subject_Name AS Subject_Name,
    cr.Activity_Type AS Activity_Type,
    cr.Hours_Per_Week AS Hours_Per_Week,
    cr.Hours_Per_Week AS hoursPerWeek,
    cr.PrK_Sub_Plan AS PrK_Sub_Plan,
    cr.PrK_Sub_Plan AS Sub_Plan_ID,
    cr.Sub_Plan_Num AS Sub_Plan_Num,
    cr.Sub_Plan_Name AS Sub_Plan_Name,
    specNames.Specialization_Names AS Specialization_Names,
    CASE
        WHEN specNames.Specialization_Names IS NOT NULL
             AND LTRIM(RTRIM(specNames.Specialization_Names)) <> N''
            THEN cr.Sub_Plan_Name + N' / ' + specNames.Specialization_Names
        ELSE cr.Sub_Plan_Name
    END AS Subplan_Specialization,
    CASE
        WHEN specNames.Specialization_Names IS NOT NULL
             AND LTRIM(RTRIM(specNames.Specialization_Names)) <> N''
            THEN cr.Sub_Plan_Name + N' / ' + specNames.Specialization_Names
        ELSE cr.Sub_Plan_Name
    END AS SubPlanSpecializationText,
    CASE
        WHEN cr.Sub_Plan_Num = 0 THEN ISNULL(ps.Student_Count, 0)
        ELSE ISNULL(sps.Student_Count, 0)
    END AS Student_Count,
    CASE
        WHEN cr.Sub_Plan_Num = 0 THEN ISNULL(pg.Group_Count, 0)
        ELSE ISNULL(sps.Group_Count, 0)
    END AS Group_Count,
    cr.PrK_Comp_Term AS PrK_Comp_Term,
    cr.PrK_Comp_Term AS Component_ID,
    cr.Substitute AS Substitute,
    cr.SubjectOrderSubst AS SubjectOrderSubst,
    cr.Fk_Spec_Treat AS SpecialTreatmentId,
    cr.SupProperty AS SupProperty,
    CONVERT(bit, CASE
        WHEN ISNULL(cr.Substitute, 0) IN (1, 2) THEN 1
        ELSE 0
    END) AS RequiresClarification,
    CONVERT(bit, CASE
        WHEN ISNULL(cr.Substitute, 0) IN (1, 2)
          OR ISNULL(cr.SubjectOrderSubst, 0) <> 0
        THEN 1
        ELSE 0
    END) AS IsVariableDiscipline,
    CASE
        WHEN ISNULL(cr.SupProperty, 0) = 55 THEN 'TECHNICAL_PLACEHOLDER'
        WHEN cr.Substitute = 1 AND cr.Fk_Spec_Treat = 9 THEN 'MFK_CHOICE'
        WHEN cr.Substitute = 1 THEN 'STUDENT_CHOICE'
        WHEN cr.Substitute = 2 THEN 'FUNCTIONAL_REPLACEMENT'
        WHEN ISNULL(cr.SubjectOrderSubst, 0) <> 0 THEN 'REPLACEMENT'
        ELSE 'NONE'
    END AS ReplacementKind,
    cr.Num_Term AS Num_Term,
    cr.Quan_Week AS Weeks_Count,
    cr.Quan_Week AS weeksCount,
    cr.Total_Hours AS Audience_Hours,
    cr.Total_Hours AS Total_Hours,
    cr.Total_Hours AS totalHours
FROM ComponentRows cr
OUTER APPLY
(
    SELECT
        STUFF
        (
            (
                SELECT DISTINCT
                    N', ' + nspec.Name_Special
                FROM dbo.Special_Sub_Plan ssp
                INNER JOIN dbo.Specialist specialist
                    ON specialist.PrK_Special = ssp.FK_Special
                INNER JOIN dbo.Name_Special nspec
                    ON nspec.PrK_Name_Special = specialist.FK_Name_Special
                WHERE ssp.NFirm = cr.NFirm
                  AND ssp.FK_Sub_Plan = cr.PrK_Sub_Plan
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            2,
            N''
        ) AS Specialization_Names
) specNames
LEFT JOIN PlanStudents ps
    ON ps.NFirm = cr.NFirm
   AND ps.FK_Plan = @PrK_Plan
LEFT JOIN PlanGroups pg
    ON pg.NFirm = cr.NFirm
   AND pg.FK_Plan = @PrK_Plan
LEFT JOIN SubPlanStudents sps
    ON sps.NFirm = cr.NFirm
   AND sps.FK_Plan = @PrK_Plan
   AND sps.PrK_Sub_Plan = cr.PrK_Sub_Plan
ORDER BY
    cr.Sub_Plan_Num,
    cr.Sub_Plan_Name,
    cr.Order_Plan,
    cr.Full_Subject_Name,
    CASE cr.Activity_Type
        WHEN N'Лекция' THEN 1
        WHEN N'Семинар' THEN 2
        WHEN N'Лабораторная' THEN 3
        WHEN N'Практика' THEN 4
        ELSE 9
    END;
