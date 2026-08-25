/*
    Печатная форма расписания по уровню образования и курсу.

    Параметры для проверки в SSMS:
    DECLARE @faculty_nfirm INT = 270;
    DECLARE @timetable_id INT = 1;
    DECLARE @education_level_id INT = 1;
    DECLARE @education_form_id INT = 1;
    DECLARE @course_no INT = 1;
    DECLARE @educ_plan_id INT = 1;
*/

-- APP_QUERY_START
SET NOCOUNT ON;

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
            FROM dbo.x_Schedule_Audience AS xsa2
            INNER JOIN dbo.Audience AS a2 ON a2.id = xsa2.audience_id
            WHERE xsa2.schedule_id = sc.id
              AND a2.education_level_id = @education_level_id
              AND a2.education_form_id = @education_form_id
              AND a2.course_no = @course_no
              AND EXISTS (
                  SELECT 1
                  FROM dbo.AudiencePlan AS ap2
                  WHERE ap2.audience_id = a2.id
                    AND ap2.nfirm = @faculty_nfirm
                    AND ap2.plan_id = @educ_plan_id
              )
              AND ISNULL(a2.is_active, 1) = 1
        ) AS matching_audience
        ORDER BY matching_audience.audience_name
        FOR XML PATH(N''), TYPE
    ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS audience_names,
    STUFF((
        SELECT N',' + CONVERT(NVARCHAR(20), matching_group.group_id)
        FROM (
            SELECT DISTINCT ag2.group_id
            FROM dbo.x_Schedule_Audience AS xsa3
            INNER JOIN dbo.Audience AS a3 ON a3.id = xsa3.audience_id
            INNER JOIN dbo.AudienceGroup AS ag2 ON ag2.audience_id = a3.id
            WHERE xsa3.schedule_id = sc.id
              AND a3.education_level_id = @education_level_id
              AND a3.education_form_id = @education_form_id
              AND a3.course_no = @course_no
              AND EXISTS (
                  SELECT 1
                  FROM dbo.AudiencePlan AS ap3
                  WHERE ap3.audience_id = a3.id
                    AND ap3.nfirm = @faculty_nfirm
                    AND ap3.plan_id = @educ_plan_id
              )
              AND ISNULL(a3.is_active, 1) = 1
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
      FROM dbo.x_Schedule_Audience AS xsa
      INNER JOIN dbo.Audience AS a ON a.id = xsa.audience_id
      WHERE xsa.schedule_id = sc.id
        AND a.education_level_id = @education_level_id
        AND a.education_form_id = @education_form_id
        AND a.course_no = @course_no
        AND EXISTS (
            SELECT 1
            FROM dbo.AudiencePlan AS ap
            WHERE ap.audience_id = a.id
              AND ap.nfirm = @faculty_nfirm
              AND ap.plan_id = @educ_plan_id
        )
        AND ISNULL(a.is_active, 1) = 1
  )
ORDER BY sc.startDt, sc.id;
