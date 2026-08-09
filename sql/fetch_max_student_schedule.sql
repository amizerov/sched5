/*
  Фактическое недельное расписание одного студента для MAX Mini App.
  DECLARE предназначены только для ручной проверки в SSMS.
*/
DECLARE @student_id INT = 1;
DECLARE @range_start DATE = '2026-08-03';
DECLARE @range_end DATE = '2026-08-10';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

;WITH StudentAudiences AS
(
    SELECT member.audience_id
    FROM dbo.AudienceMember AS member
    WHERE member.student_id = @student_id
      AND (member.valid_from IS NULL OR member.valid_from < @range_end)
      AND (member.valid_to IS NULL OR member.valid_to >= @range_start)

    UNION

    SELECT part.parent_audience_id
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = part.child_audience_id
    WHERE member.student_id = @student_id
      AND (member.valid_from IS NULL OR member.valid_from < @range_end)
      AND (member.valid_to IS NULL OR member.valid_to >= @range_start)
),
StudentSchedules AS
(
    SELECT DISTINCT schedule.id
    FROM dbo.Schedule AS schedule
    INNER JOIN dbo.Series AS series
        ON series.id = schedule.series_id
    INNER JOIN dbo.Timetable AS timetable
        ON timetable.id = series.timetable_id
       AND timetable.is_working = 1
    INNER JOIN dbo.x_Schedule_Audience AS scheduleAudience
        ON scheduleAudience.schedule_id = schedule.id
    INNER JOIN StudentAudiences AS studentAudience
        ON studentAudience.audience_id = scheduleAudience.audience_id
    WHERE ISNULL(schedule.is_cancelled, 0) = 0
      AND schedule.startDt >= @range_start
      AND schedule.startDt < @range_end
),
ScheduleTeachers AS
(
    SELECT
        link.schedule_id,
        teacher.id AS teacher_id,
        teacher.[Name] AS teacher_name,
        loadTeacher.Sex_Id AS sex_id,
        RTRIM(sex.Sex_Name) AS sex_name,
        RTRIM(sex.Short_Name) AS sex_short
    FROM dbo.x_Schedule_Prepod AS link
    INNER JOIN dbo.Prepod AS teacher
        ON teacher.id = link.prepod_id
    INNER JOIN StudentSchedules AS selected
        ON selected.id = link.schedule_id
    LEFT JOIN nagruzka.dbo.Teacher AS loadTeacher
        ON loadTeacher.Prk_Teacher = teacher.id
    LEFT JOIN nagruzka.dbo.Sex AS sex
        ON sex.Sex_Id = loadTeacher.Sex_Id

    UNION

    SELECT
        schedule.id,
        teacher.id,
        teacher.[Name],
        loadTeacher.Sex_Id,
        RTRIM(sex.Sex_Name),
        RTRIM(sex.Short_Name)
    FROM dbo.Schedule AS schedule
    INNER JOIN dbo.Prepod AS teacher
        ON teacher.id = schedule.prepod_id
    INNER JOIN StudentSchedules AS selected
        ON selected.id = schedule.id
    LEFT JOIN nagruzka.dbo.Teacher AS loadTeacher
        ON loadTeacher.Prk_Teacher = teacher.id
    LEFT JOIN nagruzka.dbo.Sex AS sex
        ON sex.Sex_Id = loadTeacher.Sex_Id
    WHERE NOT EXISTS
    (
        SELECT 1
        FROM dbo.x_Schedule_Prepod AS link
        WHERE link.schedule_id = schedule.id
    )
)
SELECT
    schedule.id AS schedule_id,
    CONVERT(CHAR(10), schedule.startDt, 23) AS lesson_date,
    CONVERT(CHAR(5), schedule.startDt, 108) AS start_time,
    CONVERT(CHAR(5), schedule.endDt, 108) AS end_time,
    subject.[Name] AS subject_name,
    series.[Name] AS series_name,
    classType.[Name] AS class_type_name,
    teacher.teacher_id,
    NULLIF(LTRIM(RTRIM(teacher.teacher_name)), N'') AS teacher_name,
    teacher.sex_id,
    NULLIF(LTRIM(RTRIM(teacher.sex_name)), N'') AS sex_name,
    NULLIF(LTRIM(RTRIM(teacher.sex_short)), N'') AS sex_short,
    COALESCE
    (
        NULLIF(LTRIM(RTRIM(schedule.room_name)), N''),
        NULLIF(LTRIM(RTRIM(room.[Number])), N''),
        NULLIF(LTRIM(RTRIM(room.[Name])), N'')
    ) AS room_name
FROM StudentSchedules AS selected
INNER JOIN dbo.Schedule AS schedule
    ON schedule.id = selected.id
INNER JOIN dbo.Series AS series
    ON series.id = schedule.series_id
LEFT JOIN dbo.Subject AS subject
    ON subject.id = series.subject_id
LEFT JOIN dbo.ClassType AS classType
    ON classType.id = schedule.classType_id
LEFT JOIN dbo.Room AS room
    ON room.id = schedule.room_id
LEFT JOIN ScheduleTeachers AS teacher
    ON teacher.schedule_id = schedule.id
ORDER BY
    schedule.startDt,
    schedule.id,
    CASE WHEN teacher.teacher_id = schedule.prepod_id THEN 0 ELSE 1 END,
    teacher.teacher_name;
