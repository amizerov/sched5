SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @PlanLoads TABLE
(
    nfirm INT NOT NULL,
    sub_plan_id INT NOT NULL,
    comp_term_id INT NOT NULL,
    cod_order_id INT NOT NULL,
    subject_id INT NOT NULL,
    class_type_id INT NOT NULL,
    year_enter INT NOT NULL,
    num_term INT NOT NULL,
    hours_per_week DECIMAL(8, 2) NOT NULL,
    weeks_count INT NOT NULL,
    special_treatment_id INT NULL,
    audience_id INT NOT NULL,
    PRIMARY KEY (nfirm, comp_term_id, class_type_id)
);

INSERT INTO @PlanLoads
(
    nfirm, sub_plan_id, comp_term_id, cod_order_id, subject_id,
    class_type_id, year_enter, num_term, hours_per_week, weeks_count,
    special_treatment_id, audience_id
)
VALUES
/*PLAN_LOAD_VALUES*/;

IF (SELECT COUNT(*) FROM @PlanLoads) < 2
BEGIN
    RAISERROR(N'Для общей серии выберите минимум две нагрузки.', 16, 1);
    RETURN;
END;

IF EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    WHERE pl.nfirm <> @nfirm
       OR pl.subject_id <> @subject_id
       OR pl.class_type_id <> @class_type_id
       OR pl.year_enter <> @year_enter
       OR pl.num_term <> @num_term
       OR pl.hours_per_week <> @hours_per_week
       OR pl.weeks_count <> @weeks_count
)
BEGIN
    RAISERROR(N'Выбранные нагрузки несовместимы.', 16, 1);
    RETURN;
END;

;WITH LatestStatus AS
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
    FROM newstud.dbo.Status AS statusRow
    WHERE EXISTS (SELECT 1 FROM @PlanLoads AS pl WHERE pl.nfirm = statusRow.NFirm)
),
TargetStudents AS
(
    SELECT DISTINCT pl.comp_term_id, pl.class_type_id, entrant.PrK_Entrant AS student_id
    FROM @PlanLoads AS pl
    INNER JOIN newstud.dbo.Sub_Plan AS subPlan
        ON subPlan.NFirm = pl.nfirm
       AND subPlan.PrK_Sub_Plan = pl.sub_plan_id
       AND subPlan.FK_Plan = @educ_plan_id
       AND ISNULL(subPlan.IsExt, 0) <> 55
    INNER JOIN newstud.dbo.Plan_Year_Enter AS planYear
        ON planYear.NFirm = pl.nfirm
       AND planYear.FK_Plan = @educ_plan_id
       AND planYear.Year_Enter = pl.year_enter
    INNER JOIN newstud.dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = planYear.NFirm
       AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
    INNER JOIN newstud.dbo.Entrant AS entrant
        ON entrant.NFirm = studentGroup.NFirm
       AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
       AND entrant.Owner_Group = studentGroup.Owner
    INNER JOIN LatestStatus AS activeStatus
        ON activeStatus.NFirm = entrant.NFirm
       AND activeStatus.FK_Entrant = entrant.PrK_Entrant
       AND activeStatus.rn = 1
       AND activeStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
    WHERE subPlan.Sub_Plan_Num = 0
       OR studentGroup.FK_Sub_Plan = pl.sub_plan_id
       OR EXISTS
       (
           SELECT 1
           FROM newstud.dbo.Entrant_Subplan AS entrantSubPlan
           WHERE entrantSubPlan.Nfirm = pl.nfirm
             AND entrantSubPlan.FK_Entrant = entrant.PrK_Entrant
             AND entrantSubPlan.FK_Sub_Plan = pl.sub_plan_id
       )
),
AudienceStudents AS
(
    SELECT DISTINCT pl.comp_term_id, pl.class_type_id, member.student_id
    FROM @PlanLoads AS pl
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = pl.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT DISTINCT pl.comp_term_id, pl.class_type_id, childMember.student_id
    FROM @PlanLoads AS pl
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = pl.audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
)
SELECT 1 AS validation_marker
INTO #PlanLoadAudienceValidation
WHERE NOT EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    WHERE NOT EXISTS
    (
        SELECT 1 FROM TargetStudents AS target
        WHERE target.comp_term_id = pl.comp_term_id
          AND target.class_type_id = pl.class_type_id
    )
)
AND NOT EXISTS
(
    SELECT 1
    FROM AudienceStudents AS member
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM TargetStudents AS target
        WHERE target.comp_term_id = member.comp_term_id
          AND target.class_type_id = member.class_type_id
          AND target.student_id = member.student_id
    )
);

IF NOT EXISTS (SELECT 1 FROM #PlanLoadAudienceValidation)
BEGIN
    RAISERROR(N'Один из составов содержит студентов, не относящихся к соответствующей плановой нагрузке, либо у нагрузки нет активных целевых студентов.', 16, 1);
    RETURN;
END;

DROP TABLE #PlanLoadAudienceValidation;

IF EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    LEFT JOIN newstud.dbo.Comp_Term AS ct
        ON ct.NFirm = pl.nfirm
       AND ct.PrK_Comp_Term = pl.comp_term_id
       AND ct.FK_Sub_Plan = pl.sub_plan_id
       AND ct.CodOrderID = pl.cod_order_id
       AND ct.Num_Term = pl.num_term
    LEFT JOIN newstud.dbo.Sub_Plan AS sp
        ON sp.NFirm = pl.nfirm
       AND sp.PrK_Sub_Plan = pl.sub_plan_id
       AND sp.FK_Plan = @educ_plan_id
    LEFT JOIN newstud.dbo.Subject_Name_Order AS sno
        ON sno.NFirm = pl.nfirm
       AND sno.PrK_Subject_Order = pl.cod_order_id
       AND sno.FK_Plan = @educ_plan_id
    WHERE ct.PrK_Comp_Term IS NULL
       OR sp.PrK_Sub_Plan IS NULL
       OR sno.PrK_Subject_Order IS NULL
       OR sno.FK_Subject_Name <> pl.subject_id
       OR ISNULL(sp.IsExt, 0) = 55
       OR ISNULL(sno.Sup_Property, 0) = 55
       OR ISNULL(ct.Substitute, 0) IN (1, 2)
       OR ISNULL(sno.Subst, 0) <> 0
       OR ISNULL(ct.Fk_Spec_Treat, 0) <> ISNULL(pl.special_treatment_id, 0)
       OR ct.Beg_Act > pl.year_enter
       OR (ct.End_Act <> 0 AND ct.End_Act < pl.year_enter)
       OR ISNULL(CASE pl.class_type_id
            WHEN 1 THEN ct.Lect_Load
            WHEN 2 THEN ct.Sem_Load
            WHEN 3 THEN ct.Lab_Load
            WHEN 4 THEN ct.Pract_Load
            ELSE 0
          END, 0) <> pl.hours_per_week
       OR ISNULL(ct.Quan_Week, 0) <> pl.weeks_count
)
BEGIN
    RAISERROR(N'Одна из выбранных плановых нагрузок изменилась. Обновите страницу.', 16, 1);
    RETURN;
END;

IF EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    LEFT JOIN dbo.Audience AS a
        ON a.id = pl.audience_id
       AND a.faculty_id = pl.nfirm
       AND a.timetable_id = @timetable_id
       AND EXISTS (
           SELECT 1 FROM dbo.AudiencePlan AS planLink
           WHERE planLink.audience_id = a.id
             AND planLink.nfirm = pl.nfirm
             AND planLink.plan_id = @educ_plan_id
       )
       AND EXISTS (
           SELECT 1 FROM dbo.AudienceSubplan AS subplanLink
           WHERE subplanLink.audience_id = a.id
             AND subplanLink.nfirm = pl.nfirm
             AND subplanLink.subplan_id = pl.sub_plan_id
       )
       AND a.year_enter = pl.year_enter
       AND a.num_term = pl.num_term
       AND ISNULL(a.is_active, 1) = 1
    WHERE a.id IS NULL
)
BEGIN
    RAISERROR(N'Состав одной из выбранных нагрузок отсутствует или больше не активен.', 16, 1);
    RETURN;
END;

IF EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.AudienceMember AS member
        WHERE member.audience_id = pl.audience_id
          AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
          AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

        UNION ALL

        SELECT 1
        FROM dbo.AudiencePart AS part
        INNER JOIN dbo.AudienceMember AS childMember
            ON childMember.audience_id = part.child_audience_id
           AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
           AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
        WHERE part.parent_audience_id = pl.audience_id
    )
)
BEGIN
    RAISERROR(N'В одном из выбранных составов нет участников.', 16, 1);
    RETURN;
END;

IF EXISTS
(
    SELECT 1
    FROM @PlanLoads AS pl
    INNER JOIN dbo.x_Series_PlanLoad AS existing WITH (UPDLOCK, HOLDLOCK)
        ON existing.nfirm = pl.nfirm
       AND existing.comp_term_id = pl.comp_term_id
       AND existing.class_type_id = pl.class_type_id
       AND existing.educ_plan_id = @educ_plan_id
       AND existing.year_enter = pl.year_enter
       AND existing.num_term = pl.num_term
)
BEGIN
    RAISERROR(N'Одна из выбранных нагрузок уже связана с серией. Обновите страницу.', 16, 1);
    RETURN;
END;

IF NOT EXISTS (SELECT 1 FROM dbo.Subject WITH (UPDLOCK, HOLDLOCK) WHERE id = @subject_id)
BEGIN
    INSERT INTO dbo.Subject (id, [Name], facultet_id, Semestr)
    VALUES (@subject_id, @subject_name, @nfirm, @num_term);
END;

IF @prepod_id IS NOT NULL AND @prepod_id > 0
   AND NOT EXISTS (SELECT 1 FROM dbo.Prepod WITH (UPDLOCK, HOLDLOCK) WHERE id = @prepod_id)
BEGIN
    INSERT INTO dbo.Prepod (id, [Name])
    VALUES (@prepod_id, COALESCE(NULLIF(LTRIM(RTRIM(@prepod_name)), N''), N'Преподаватель'));
END;

DECLARE @InsertedSeries TABLE (series_id INT NOT NULL);

INSERT INTO dbo.Series
(
    [Name], [Description], timetable_id, educplan_id, subject_id,
    prepod_id, classType_id, hoursLoad, weeks_count, kurs,
    type_business_id, educ_year_start, week_parity, subplan_id
)
OUTPUT INSERTED.id INTO @InsertedSeries(series_id)
VALUES
(
    @series_name,
    N'Общая серия для нагрузок нескольких подпланов.',
    @timetable_id,
    @educ_plan_id,
    @subject_id,
    @prepod_id,
    @class_type_id,
    @hours_per_week,
    @weeks_count,
    @kurs,
    1,
    @academic_year_start,
    0,
    NULL
);

DECLARE @series_id INT;
SELECT TOP (1) @series_id = series_id FROM @InsertedSeries;

INSERT INTO dbo.x_Series_PlanLoad
(
    series_id, nfirm, educ_plan_id, sub_plan_id, comp_term_id,
    subject_id, class_type_id, year_enter, num_term,
    hours_per_week, weeks_count, audience_id
)
SELECT
    @series_id, pl.nfirm, @educ_plan_id, pl.sub_plan_id, pl.comp_term_id,
    pl.subject_id, pl.class_type_id, pl.year_enter, pl.num_term,
    pl.hours_per_week, pl.weeks_count, pl.audience_id
FROM @PlanLoads AS pl;

;WITH DistinctAudiences AS
(
    SELECT
        audience_id,
        ROW_NUMBER() OVER (ORDER BY audience_id) AS audience_order
    FROM @PlanLoads
    GROUP BY audience_id
)
INSERT INTO dbo.x_Series_Audience (series_id, audience_id, role_type)
SELECT
    @series_id,
    da.audience_id,
    CASE WHEN da.audience_order = 1 THEN N'primary' ELSE N'secondary' END
FROM DistinctAudiences AS da;

IF @prepod_id IS NOT NULL AND @prepod_id > 0
BEGIN
    INSERT INTO dbo.x_Prepod_Series (series_id, prepod_id)
    SELECT @series_id, @prepod_id
    WHERE NOT EXISTS
    (
        SELECT 1 FROM dbo.x_Prepod_Series
        WHERE series_id = @series_id AND prepod_id = @prepod_id
    );

    UPDATE target
    SET
        prepod_id = @prepod_id,
        prepod_name = COALESCE(NULLIF(LTRIM(RTRIM(@prepod_name)), N''), target.prepod_name),
        updated_at = SYSDATETIME()
    FROM dbo.PlanLoadPrepod AS target
    INNER JOIN @PlanLoads AS pl
        ON pl.sub_plan_id = target.sub_plan_id
       AND pl.comp_term_id = target.comp_term_id
       AND pl.subject_id = target.subject_id
       AND pl.class_type_id = target.class_type_id
    WHERE target.faculty_id = @nfirm
      AND target.timetable_id = @timetable_id
      AND target.educ_plan_id = @educ_plan_id;

    INSERT INTO dbo.PlanLoadPrepod
    (
        faculty_id, timetable_id, educ_plan_id, sub_plan_id,
        comp_term_id, subject_id, class_type_id, prepod_id, prepod_name
    )
    SELECT
        @nfirm, @timetable_id, @educ_plan_id, pl.sub_plan_id,
        pl.comp_term_id, pl.subject_id, pl.class_type_id,
        @prepod_id, COALESCE(NULLIF(LTRIM(RTRIM(@prepod_name)), N''), N'Преподаватель')
    FROM @PlanLoads AS pl
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.PlanLoadPrepod AS existing
        WHERE existing.faculty_id = @nfirm
          AND existing.timetable_id = @timetable_id
          AND existing.educ_plan_id = @educ_plan_id
          AND existing.sub_plan_id = pl.sub_plan_id
          AND existing.comp_term_id = pl.comp_term_id
          AND existing.subject_id = pl.subject_id
          AND existing.class_type_id = pl.class_type_id
    );
END;

SELECT @series_id AS series_id;
