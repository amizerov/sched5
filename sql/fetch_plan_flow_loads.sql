SET NOCOUNT ON;

;WITH LastStatus AS
(
    SELECT
        statusRow.FK_Entrant,
        statusRow.NFirm,
        statusRow.FK_Status_Type,
        ROW_NUMBER() OVER
        (
            PARTITION BY statusRow.FK_Entrant, statusRow.NFirm
            ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
        ) AS rn
    FROM dbo.Status AS statusRow
    WHERE statusRow.NFirm = @nfirm
      AND DATEDIFF(YEAR, statusRow.Status_Date, GETDATE()) < 3
)
SELECT FK_Entrant, NFirm
INTO #ActiveEntrants
FROM LastStatus
WHERE rn = 1
  AND FK_Status_Type IN (1, 2, 3, 4, 5, 9);

;WITH PlanStudents AS
(
    SELECT
        pye.NFirm,
        pye.FK_Plan,
        COUNT(DISTINCT entrant.PrK_Entrant) AS student_count
    FROM dbo.Plan_Year_Enter AS pye
    INNER JOIN dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = pye.NFirm
       AND studentGroup.FK_Plan_Year = pye.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN #ActiveEntrants AS activeEntrant
        ON activeEntrant.NFirm = entrant.NFirm
       AND activeEntrant.FK_Entrant = entrant.PrK_Entrant
    WHERE pye.NFirm = @nfirm
      AND pye.FK_Plan = @educ_plan_id
      AND pye.Year_Enter = @year_enter
    GROUP BY pye.NFirm, pye.FK_Plan
),
SubPlanStudents AS
(
    SELECT
        pye.NFirm,
        pye.FK_Plan,
        studentGroup.FK_Sub_Plan,
        COUNT(DISTINCT entrant.PrK_Entrant) AS student_count
    FROM dbo.Plan_Year_Enter AS pye
    INNER JOIN dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = pye.NFirm
       AND studentGroup.FK_Plan_Year = pye.PrK_Plan_Year
    INNER JOIN dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN #ActiveEntrants AS activeEntrant
        ON activeEntrant.NFirm = entrant.NFirm
       AND activeEntrant.FK_Entrant = entrant.PrK_Entrant
    WHERE pye.NFirm = @nfirm
      AND pye.FK_Plan = @educ_plan_id
      AND pye.Year_Enter = @year_enter
      AND studentGroup.FK_Sub_Plan IS NOT NULL
    GROUP BY pye.NFirm, pye.FK_Plan, studentGroup.FK_Sub_Plan
),
Components AS
(
    SELECT
        ct.PrK_Comp_Term AS comp_term_id,
        LTRIM(RTRIM(ep.Name_Plan)) AS educ_plan_name,
        ct.CodOrderID AS cod_order_id,
        ct.FK_Sub_Plan AS sub_plan_id,
        sp.Sub_Plan_Num AS sub_plan_num,
        LTRIM(RTRIM(sp.Sub_Plan_Name)) AS sub_plan_name,
        sno.FK_Subject_Name AS subject_id,
        LTRIM(RTRIM(sn.Full_Subject_Name)) AS subject_name,
        ct.Num_Term AS num_term,
        ct.Quan_Week AS weeks_count,
        ct.Lect_Load,
        ct.Sem_Load,
        ct.Lab_Load,
        ct.Pract_Load,
        ct.Substitute,
        sno.Subst AS subject_order_subst,
        ct.Fk_Spec_Treat AS special_treatment_id
    FROM dbo.Comp_Term AS ct
    INNER JOIN dbo.Educ_Plan AS ep
        ON ep.NFirm = ct.NFirm
       AND ep.PrK_Plan = @educ_plan_id
    INNER JOIN dbo.Sub_Plan AS sp
        ON sp.NFirm = ct.NFirm
       AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
       AND sp.FK_Plan = @educ_plan_id
    INNER JOIN dbo.Subject_Name_Order AS sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = @educ_plan_id
    INNER JOIN dbo.Subject_Name AS sn
        ON sn.NFirm = sno.Sub_NFirm
       AND sn.PrK_Subject_Name = sno.FK_Subject_Name
    WHERE ct.NFirm = @nfirm
      AND ct.Num_Term = @num_term
      AND ct.Beg_Act <= @year_enter
      AND (ct.End_Act = 0 OR ct.End_Act >= @year_enter)
      AND ISNULL(sp.IsExt, 0) <> 55
      AND ISNULL(sno.Sup_Property, 0) <> 55
)
SELECT
    c.comp_term_id,
    c.educ_plan_name,
    c.cod_order_id,
    c.sub_plan_id,
    c.sub_plan_num,
    c.sub_plan_name,
    c.subject_id,
    c.subject_name,
    c.num_term,
    c.weeks_count,
    v.class_type_id,
    v.class_type_name,
    v.load_kind,
    CONVERT(DECIMAL(8, 2), v.hours_per_week) AS hours_per_week,
    CONVERT(DECIMAL(12, 2), v.hours_per_week * c.weeks_count) AS total_hours,
    c.Substitute AS substitute,
    c.subject_order_subst,
    c.special_treatment_id,
    CASE
        WHEN c.sub_plan_num = 0 THEN ISNULL(planStudents.student_count, 0)
        ELSE ISNULL(subPlanStudents.student_count, 0)
    END AS target_student_count,
    CASE
        WHEN c.Substitute = 1 AND c.special_treatment_id = 9 THEN 'MFK_CHOICE'
        WHEN c.Substitute = 1 THEN 'STUDENT_CHOICE'
        WHEN c.Substitute = 2 THEN 'FUNCTIONAL_REPLACEMENT'
        WHEN ISNULL(c.subject_order_subst, 0) <> 0 THEN 'REPLACEMENT'
        ELSE 'NONE'
    END AS replacement_kind
FROM Components AS c
LEFT JOIN PlanStudents AS planStudents
    ON planStudents.NFirm = @nfirm
   AND planStudents.FK_Plan = @educ_plan_id
LEFT JOIN SubPlanStudents AS subPlanStudents
    ON subPlanStudents.NFirm = @nfirm
   AND subPlanStudents.FK_Plan = @educ_plan_id
   AND subPlanStudents.FK_Sub_Plan = c.sub_plan_id
CROSS APPLY
(
    VALUES
        (1, N'Лекция', N'lecture', c.Lect_Load),
        (2, N'Семинар', N'seminar', c.Sem_Load),
        (3, N'Лабораторная работа', N'laboratory', c.Lab_Load),
        (4, N'Практикум', N'practice', c.Pract_Load)
) AS v(class_type_id, class_type_name, load_kind, hours_per_week)
WHERE ISNULL(v.hours_per_week, 0) > 0
  AND ISNULL(c.weeks_count, 0) > 0
ORDER BY
    c.subject_name,
    v.class_type_id,
    c.sub_plan_num,
    c.sub_plan_name;

/*
  Active study groups for the same plan and admission year.
  TypeScript applies the subplan rule when assembling a load cluster:
  - subplan No. 0 uses every row from this result set;
  - subplan No. > 0 uses only rows with the exact sub_plan_id.
*/
SELECT DISTINCT
    studentGroup.PrK_Group_Stud AS group_id,
    studentGroup.Owner AS group_owner,
    studentGroup.FK_Sub_Plan AS sub_plan_id,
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
INNER JOIN #ActiveEntrants AS activeEntrant
    ON activeEntrant.NFirm = entrant.NFirm
   AND activeEntrant.FK_Entrant = entrant.PrK_Entrant
WHERE pye.NFirm = @nfirm
  AND pye.FK_Plan = @educ_plan_id
  AND pye.Year_Enter = @year_enter
ORDER BY
    group_name,
    group_id,
    student_id;

DROP TABLE #ActiveEntrants;
