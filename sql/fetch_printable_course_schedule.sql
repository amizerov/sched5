/*
    Печатная форма расписания по уровню образования и курсу.

    Параметры для проверки в SSMS:
    DECLARE @faculty_nfirm INT = 270;
    DECLARE @timetable_id INT = 1;
    DECLARE @education_level_id INT = 1;
    DECLARE @education_form_id INT = 1;
    DECLARE @course_no INT = 1;
    DECLARE @educ_plan_id INT = NULL; -- NULL = все учебные планы
*/

-- APP_QUERY_START
SET NOCOUNT ON;

CREATE TABLE #RelevantPlan
(
    plan_id INT NOT NULL PRIMARY KEY
);

IF @educ_plan_id IS NULL
BEGIN
    INSERT INTO #RelevantPlan (plan_id)
    SELECT DISTINCT ap.plan_id
    FROM dbo.AudiencePlan AS ap
    WHERE ap.nfirm = @faculty_nfirm;
END
ELSE
BEGIN
    INSERT INTO #RelevantPlan (plan_id) VALUES (@educ_plan_id);
END;

;WITH ScheduleAudienceTree AS
(
    SELECT
        xsa.schedule_id,
        xsa.audience_id AS root_audience_id,
        xsa.audience_id,
        CAST(N',' + CONVERT(NVARCHAR(20), xsa.audience_id) + N',' AS NVARCHAR(MAX)) AS visited_path
    FROM dbo.x_Schedule_Audience AS xsa

    UNION ALL

    SELECT
        tree.schedule_id,
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CONVERT(NVARCHAR(20), part.child_audience_id) + N',' AS NVARCHAR(MAX))
    FROM ScheduleAudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CONVERT(NVARCHAR(20), part.child_audience_id) + N',', tree.visited_path) = 0
),
MatchingScheduleAudience AS
(
    SELECT DISTINCT tree.schedule_id, tree.root_audience_id
    FROM ScheduleAudienceTree AS tree
    INNER JOIN dbo.Audience AS effective_audience ON effective_audience.id = tree.audience_id
    INNER JOIN dbo.AudiencePlan AS effective_plan
      ON effective_plan.audience_id = effective_audience.id
     AND effective_plan.nfirm = @faculty_nfirm
    INNER JOIN #RelevantPlan AS relevant_plan
      ON relevant_plan.plan_id = effective_plan.plan_id
    WHERE effective_audience.education_level_id = @education_level_id
      AND effective_audience.education_form_id = @education_form_id
      AND effective_audience.course_no = @course_no
      AND ISNULL(effective_audience.is_active, 1) = 1
),
MatchingScheduleGroup AS
(
    SELECT DISTINCT tree.schedule_id, group_link.group_id
    FROM ScheduleAudienceTree AS tree
    INNER JOIN dbo.Audience AS effective_audience ON effective_audience.id = tree.audience_id
    INNER JOIN dbo.AudiencePlan AS effective_plan
      ON effective_plan.audience_id = effective_audience.id
     AND effective_plan.nfirm = @faculty_nfirm
    INNER JOIN #RelevantPlan AS relevant_plan
      ON relevant_plan.plan_id = effective_plan.plan_id
    INNER JOIN dbo.AudienceGroup AS group_link ON group_link.audience_id = tree.audience_id
    WHERE effective_audience.education_level_id = @education_level_id
      AND effective_audience.education_form_id = @education_form_id
      AND effective_audience.course_no = @course_no
      AND ISNULL(effective_audience.is_active, 1) = 1
)
SELECT
    sc.id AS schedule_id,
    sc.series_id,
    s.[Name] AS series_name,
    ct.[Name] AS class_type_name,
    ((DATEDIFF(DAY, CONVERT(DATE, '19000101', 112), CONVERT(DATE, sc.startDt)) % 7 + 7) % 7) AS day_of_week,
    CONVERT(CHAR(5), sc.startDt, 108) AS start_time,
    CONVERT(CHAR(5), sc.endDt, 108) AS end_time,
    CONVERT(CHAR(10), sc.startDt, 23) AS lesson_date,
    COALESCE(NULLIF(LTRIM(RTRIM(sc.room_name)), N''), NULLIF(LTRIM(RTRIM(r.[Number])), N''), N'') AS room_name,
    STUFF((
        SELECT N', ' + matching_audience.audience_name
        FROM (
            SELECT DISTINCT COALESCE(NULLIF(LTRIM(RTRIM(a2.[ShortName])), N''), NULLIF(LTRIM(RTRIM(a2.[Name])), N''), CONCAT(N'Состав #', a2.id)) AS audience_name
            FROM MatchingScheduleAudience AS matching
            INNER JOIN dbo.Audience AS a2 ON a2.id = matching.root_audience_id
            WHERE matching.schedule_id = sc.id
              AND ISNULL(a2.is_active, 1) = 1
        ) AS matching_audience
        ORDER BY matching_audience.audience_name
        FOR XML PATH(N''), TYPE
    ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS audience_names,
    STUFF((
        SELECT N',' + CONVERT(NVARCHAR(20), matching_group.group_id)
        FROM (
            SELECT DISTINCT matching.group_id
            FROM MatchingScheduleGroup AS matching
            WHERE matching.schedule_id = sc.id
        ) AS matching_group
        ORDER BY matching_group.group_id
        FOR XML PATH(N''), TYPE
    ).value(N'.', N'nvarchar(max)'), 1, 1, N'') AS group_ids,
    STUFF((
        SELECT N', ' + schedule_teacher.teacher_name
        FROM (
            SELECT DISTINCT NULLIF(LTRIM(RTRIM(p2.[Name])), N'') AS teacher_name
            FROM dbo.Prepod AS p2
            WHERE p2.id = sc.prepod_id
               OR EXISTS (
                    SELECT 1
                    FROM dbo.x_Schedule_Prepod AS xsp2
                    WHERE xsp2.schedule_id = sc.id
                      AND xsp2.prepod_id = p2.id
               )
        ) AS schedule_teacher
        WHERE schedule_teacher.teacher_name IS NOT NULL
        ORDER BY schedule_teacher.teacher_name
        FOR XML PATH(N''), TYPE
    ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS teacher_names
FROM dbo.Schedule AS sc
INNER JOIN dbo.Series AS s ON s.id = sc.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
LEFT JOIN dbo.ClassType AS ct ON ct.id = sc.classType_id
LEFT JOIN dbo.Room AS r ON r.id = sc.room_id
WHERE t.id = @timetable_id
  AND f.NFirm = @faculty_nfirm
  AND ISNULL(sc.is_cancelled, 0) = 0
  AND EXISTS (
      SELECT 1
      FROM MatchingScheduleAudience AS matching
      WHERE matching.schedule_id = sc.id
  )
ORDER BY sc.startDt, sc.id
OPTION (MAXRECURSION 50, RECOMPILE);
