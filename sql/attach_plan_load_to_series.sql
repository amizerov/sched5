SET NOCOUNT ON;
SET XACT_ABORT ON;

IF NOT EXISTS
(
    SELECT 1
    FROM dbo.Comp_Term AS ct WITH (UPDLOCK, HOLDLOCK)
    INNER JOIN dbo.Subject_Name_Order AS sno
        ON sno.NFirm = ct.NFirm
       AND sno.Prk_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = @educ_plan_id
    WHERE ct.NFirm = @nfirm
      AND ct.PrK_Comp_Term = @comp_term_id
      AND ct.FK_Sub_Plan = @sub_plan_id
      AND ct.Num_Term = @num_term
      AND sno.FK_Subject_Name = @subject_id
      AND ct.Quan_Week = @weeks_count
      AND CASE @class_type_id
            WHEN 1 THEN ct.Lect_Load
            WHEN 2 THEN ct.Sem_Load
            WHEN 3 THEN ct.Lab_Load
            WHEN 4 THEN ct.Pract_Load
          END = @hours_per_week
)
BEGIN
    RAISERROR(N'Плановая нагрузка была изменена или не соответствует переданным параметрам.', 16, 1);
    RETURN;
END;

DECLARE @locked_series_id INT;
SELECT @locked_series_id = s.id
FROM msu_sched.dbo.Series AS s WITH (UPDLOCK, HOLDLOCK)
WHERE s.id = @series_id
  AND s.timetable_id = @timetable_id
  AND s.educplan_id = @educ_plan_id
  AND s.subject_id = @subject_id
  AND s.classType_id = @class_type_id
  AND s.hoursLoad = @hours_per_week
  AND s.weeks_count = @weeks_count
  AND s.educ_year_start = @academic_year_start
  AND s.kurs = @kurs
  AND (@type_business_id IS NULL OR s.type_business_id = @type_business_id);

IF @locked_series_id IS NULL
BEGIN
    RAISERROR(N'Серия была изменена или больше не совместима с нагрузкой.', 16, 1);
    RETURN;
END;

IF OBJECT_ID(N'tempdb..#TargetStudents', N'U') IS NOT NULL DROP TABLE #TargetStudents;
CREATE TABLE #TargetStudents (student_id INT NOT NULL PRIMARY KEY);

;WITH LastStatus AS
(
    SELECT st.NFirm, st.FK_Entrant, st.FK_Status_Type,
        ROW_NUMBER() OVER (PARTITION BY st.NFirm, st.FK_Entrant ORDER BY st.Status_Date DESC, st.PrK_Status DESC) AS rn
    FROM dbo.Status AS st
    WHERE st.NFirm = @nfirm
)
INSERT INTO #TargetStudents (student_id)
SELECT DISTINCT en.PrK_Entrant
FROM dbo.Plan_Year_Enter AS pye
INNER JOIN dbo.Group_Stud AS gs ON gs.NFirm = pye.NFirm AND gs.FK_Plan_Year = pye.PrK_Plan_Year
INNER JOIN dbo.Entrant AS en ON en.NFirm = gs.NFirm AND en.Owner_Group = gs.Owner AND en.FK_Group_Stud = gs.PrK_Group_Stud
INNER JOIN LastStatus AS ls ON ls.NFirm = en.NFirm AND ls.FK_Entrant = en.PrK_Entrant AND ls.rn = 1 AND ls.FK_Status_Type IN (1,2,3,4,5,9)
WHERE pye.NFirm = @nfirm
  AND pye.FK_Plan = @educ_plan_id
  AND pye.Year_Enter = @year_enter
  AND
  (
      @sub_plan_num = 0
      OR gs.FK_Sub_Plan = @sub_plan_id
      OR EXISTS
      (
          SELECT 1
          FROM dbo.Entrant_Subplan AS entrantSubPlan
          WHERE entrantSubPlan.Nfirm = @nfirm
            AND entrantSubPlan.FK_Entrant = en.PrK_Entrant
            AND entrantSubPlan.FK_Sub_Plan = @sub_plan_id
      )
  );

IF NOT EXISTS (SELECT 1 FROM #TargetStudents)
BEGIN
    RAISERROR(N'В выбранной плановой нагрузке нет активных слушателей.', 16, 1);
    RETURN;
END;

IF @max_capacity IS NOT NULL
BEGIN
    DECLARE @students_after_attach INT;
    ;WITH SeriesMembers AS
    (
        SELECT am.student_id
        FROM msu_sched.dbo.x_Series_Audience AS xsa
        INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = xsa.audience_id
        WHERE xsa.series_id = @series_id
        UNION
        SELECT am.student_id
        FROM msu_sched.dbo.x_Series_Audience AS xsa
        INNER JOIN msu_sched.dbo.AudiencePart AS ap ON ap.parent_audience_id = xsa.audience_id
        INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = ap.child_audience_id
        WHERE xsa.series_id = @series_id
        UNION
        SELECT student_id FROM #TargetStudents
    )
    SELECT @students_after_attach = COUNT(DISTINCT student_id) FROM SeriesMembers;

    IF @students_after_attach > @max_capacity
    BEGIN
        RAISERROR(N'После присоединения слушателей вместимости аудитории недостаточно.', 16, 1);
        RETURN;
    END;
END;

IF EXISTS
(
    SELECT 1
    FROM #TargetStudents AS ts
    INNER JOIN
    (
        SELECT DISTINCT xsa.series_id, am.student_id
        FROM msu_sched.dbo.x_Series_Audience AS xsa
        INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = xsa.audience_id
        UNION
        SELECT DISTINCT xsa.series_id, am.student_id
        FROM msu_sched.dbo.x_Series_Audience AS xsa
        INNER JOIN msu_sched.dbo.AudiencePart AS ap ON ap.parent_audience_id = xsa.audience_id
        INNER JOIN msu_sched.dbo.AudienceMember AS am ON am.audience_id = ap.child_audience_id
    ) AS other_members ON other_members.student_id = ts.student_id
    INNER JOIN msu_sched.dbo.SeriesSlot AS other_slot
        ON other_slot.series_id = other_members.series_id AND other_slot.is_active = 1
    INNER JOIN msu_sched.dbo.SeriesSlot AS candidate_slot
       ON candidate_slot.series_id = @series_id AND candidate_slot.is_active = 1
       AND candidate_slot.day_of_week = other_slot.day_of_week
       AND candidate_slot.start_time < other_slot.end_time
       AND candidate_slot.end_time > other_slot.start_time
    WHERE other_members.series_id <> @series_id
)
BEGIN
    RAISERROR(N'У одного или нескольких слушателей возникнет конфликт расписания.', 16, 1);
    RETURN;
END;

DECLARE @audience_code NVARCHAR(80) = N'planload:' + CAST(@nfirm AS NVARCHAR(10)) + N':'
    + CAST(@timetable_id AS NVARCHAR(20)) + N':' + CAST(@educ_plan_id AS NVARCHAR(20)) + N':'
    + CAST(@sub_plan_id AS NVARCHAR(20)) + N':' + CAST(@year_enter AS NVARCHAR(10)) + N':'
    + CAST(@num_term AS NVARCHAR(10));
DECLARE @audience_id INT;

SELECT @audience_id = a.id
FROM msu_sched.dbo.Audience AS a WITH (UPDLOCK, HOLDLOCK)
WHERE a.[Code] = @audience_code
  AND a.source_system = N'plan_load';

IF @audience_id IS NULL
BEGIN
    INSERT INTO msu_sched.dbo.Audience
    (
        [Name], [ShortName], [Code], [AudienceType], faculty_id, course_no,
        education_form_id, expected_count, scope_type, timetable_id,
        subject_id, num_term, year_enter, source_system, external_id,
        is_active, [Comment]
    )
    VALUES
    (
        @audience_name, @audience_name, @audience_code, N'virtual', @nfirm, @kurs,
        @form_educ_id, (SELECT COUNT(*) FROM #TargetStudents), N'timetable', @timetable_id,
        @subject_id, @num_term, @year_enter, N'plan_load',
        CAST(@comp_term_id AS NVARCHAR(20)), 1, N'Состав слушателей плановой нагрузки, присоединённой к общей серии.'
    );
    SET @audience_id = SCOPE_IDENTITY();
END;

IF NOT EXISTS
(
    SELECT 1 FROM msu_sched.dbo.AudiencePlan
    WHERE audience_id = @audience_id AND nfirm = @nfirm AND plan_id = @educ_plan_id
)
BEGIN
    INSERT INTO msu_sched.dbo.AudiencePlan (audience_id, nfirm, plan_id)
    VALUES (@audience_id, @nfirm, @educ_plan_id);
END;

IF NOT EXISTS
(
    SELECT 1 FROM msu_sched.dbo.AudienceSubplan
    WHERE audience_id = @audience_id AND nfirm = @nfirm AND subplan_id = @sub_plan_id
)
BEGIN
    INSERT INTO msu_sched.dbo.AudienceSubplan (audience_id, nfirm, subplan_id)
    VALUES (@audience_id, @nfirm, @sub_plan_id);
END;

IF EXISTS
(
    SELECT 1
    FROM msu_sched.dbo.Audience
    WHERE id = @audience_id AND source_system = N'plan_load'
)
BEGIN
    DELETE member
    FROM msu_sched.dbo.AudienceMember AS member
    WHERE member.audience_id = @audience_id
      AND NOT EXISTS
      (
          SELECT 1 FROM #TargetStudents AS target
          WHERE target.student_id = member.student_id
      );

    UPDATE msu_sched.dbo.Audience
    SET expected_count = (SELECT COUNT(*) FROM #TargetStudents),
        scope_type = N'timetable',
        timetable_id = @timetable_id,
        updated_at = SYSDATETIME()
    WHERE id = @audience_id;
END;

INSERT INTO msu_sched.dbo.AudienceMember (audience_id, student_id, membership_type)
SELECT @audience_id, ts.student_id, N'plan_load'
FROM #TargetStudents AS ts
WHERE NOT EXISTS
(
    SELECT 1 FROM msu_sched.dbo.AudienceMember AS existing
    WHERE existing.audience_id = @audience_id AND existing.student_id = ts.student_id
);

IF NOT EXISTS
(
    SELECT 1 FROM msu_sched.dbo.x_Series_PlanLoad WITH (UPDLOCK, HOLDLOCK)
    WHERE series_id = @series_id AND nfirm = @nfirm
      AND comp_term_id = @comp_term_id AND class_type_id = @class_type_id
)
BEGIN
    INSERT INTO msu_sched.dbo.x_Series_PlanLoad
    (
        series_id, nfirm, educ_plan_id, sub_plan_id, comp_term_id, subject_id,
        class_type_id, year_enter, num_term, hours_per_week, weeks_count, audience_id
    )
    VALUES
    (
        @series_id, @nfirm, @educ_plan_id, @sub_plan_id, @comp_term_id, @subject_id,
        @class_type_id, @year_enter, @num_term, @hours_per_week, @weeks_count, @audience_id
    );
END;
ELSE
BEGIN
    UPDATE msu_sched.dbo.x_Series_PlanLoad
    SET educ_plan_id = @educ_plan_id,
        sub_plan_id = @sub_plan_id,
        subject_id = @subject_id,
        year_enter = @year_enter,
        num_term = @num_term,
        hours_per_week = @hours_per_week,
        weeks_count = @weeks_count,
        audience_id = @audience_id
    WHERE series_id = @series_id
      AND nfirm = @nfirm
      AND comp_term_id = @comp_term_id
      AND class_type_id = @class_type_id;
END;

SELECT
    @series_id AS series_id,
    @audience_id AS audience_id,
    (SELECT COUNT(*) FROM #TargetStudents) AS attached_student_count;
