/*
  Проверка размещения занятия.

  Входные параметры:
    @schedule_id       INT            -- текущее занятие; исключается из результатов
    @series_id         INT            -- серия; используется для определения расписания
    @timetable_id      INT            -- выбранное расписание
    @start_dt          DATETIME2      -- начало проверяемого занятия
    @end_dt            DATETIME2      -- окончание проверяемого занятия
    @room_id           INT            -- аудитория
    @teacher_ids_xml   NVARCHAR(MAX)  -- <ids><teacher id="..." /></ids>
    @audience_ids_xml  NVARCHAR(MAX)  -- <ids><audience id="..." /></ids>

  Результаты:
    1. Фактическая и ожидаемая численность слушателей.
    2. Пересекающиеся занятия с признаками конфликта аудитории,
       преподавателей, студентов и сохранённых составов.

  Проверка выполняется только внутри одного timetable_id.
*/

-- Значения для ручного запуска в SSMS.
DECLARE @schedule_id INT = NULL;
DECLARE @series_id INT = NULL;
DECLARE @timetable_id INT = NULL;
DECLARE @start_dt DATETIME2 = '2025-09-01T08:30:00';
DECLARE @end_dt DATETIME2 = '2025-09-01T10:00:00';
DECLARE @room_id INT = NULL;
DECLARE @teacher_ids_xml NVARCHAR(MAX) = N'<ids />';
DECLARE @audience_ids_xml NVARCHAR(MAX) = N'<ids />';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @effective_timetable_id INT = @timetable_id;

IF @effective_timetable_id IS NULL AND @series_id IS NOT NULL
BEGIN
    SELECT @effective_timetable_id = series.timetable_id
    FROM msu_sched.dbo.Series AS series
    WHERE series.id = @series_id;
END;

DECLARE @TeacherIds TABLE
(
    id INT NOT NULL PRIMARY KEY
);

DECLARE @AudienceIds TABLE
(
    id INT NOT NULL PRIMARY KEY
);

DECLARE @CandidateStudents TABLE
(
    student_id INT NOT NULL PRIMARY KEY
);

DECLARE @SelectedAudienceScopes TABLE
(
    audience_id INT NOT NULL PRIMARY KEY
);

DECLARE @teacher_document XML = CONVERT(XML, @teacher_ids_xml);
DECLARE @audience_document XML = CONVERT(XML, @audience_ids_xml);

INSERT INTO @TeacherIds (id)
SELECT DISTINCT
    CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)'))
FROM @teacher_document.nodes('/ids/teacher') AS teacher(node)
WHERE CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

INSERT INTO @AudienceIds (id)
SELECT DISTINCT
    CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)'))
FROM @audience_document.nodes('/ids/audience') AS audience(node)
WHERE CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

-- Фактические студенты выбранных составов, включая дочерние составы.
;WITH SelectedAudienceTree AS
(
    SELECT
        selected.id AS audience_id,
        CAST(N',' + CAST(selected.id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM @AudienceIds AS selected

    UNION ALL

    SELECT
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM SelectedAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
)
INSERT INTO @SelectedAudienceScopes (audience_id)
SELECT DISTINCT tree.audience_id
FROM SelectedAudienceTree AS tree
OPTION (MAXRECURSION 0);

INSERT INTO @CandidateStudents (student_id)
SELECT DISTINCT member.student_id
FROM @SelectedAudienceScopes AS tree
INNER JOIN msu_sched.dbo.AudienceMember AS member
    ON member.audience_id = tree.audience_id
;

-- Первый result set: численность для проверки вместимости аудитории.
SELECT
    COUNT(*) AS actual_listener_count,
    COALESCE
    (
        (
            SELECT SUM
            (
                CASE
                    WHEN audience.expected_count > 0 THEN audience.expected_count
                    ELSE 0
                END
            )
            FROM @AudienceIds AS selected
            INNER JOIN msu_sched.dbo.Audience AS audience
                ON audience.id = selected.id
        ),
        0
    ) AS expected_listener_count
FROM @CandidateStudents;

;WITH OtherTeachers AS
(
    SELECT link.schedule_id, link.prepod_id
    FROM msu_sched.dbo.x_Schedule_Prepod AS link

    UNION

    SELECT schedule.id, schedule.prepod_id
    FROM msu_sched.dbo.Schedule AS schedule
    WHERE schedule.prepod_id IS NOT NULL
),
OtherAudiences AS
(
    SELECT link.schedule_id, link.audience_id
    FROM msu_sched.dbo.x_Schedule_Audience AS link
),
OtherAudienceTree AS
(
    SELECT
        link.schedule_id,
        link.audience_id,
        CAST(N',' + CAST(link.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM msu_sched.dbo.x_Schedule_Audience AS link

    UNION ALL

    SELECT
        tree.schedule_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM OtherAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
),
OtherStudents AS
(
    SELECT tree.schedule_id, member.student_id
    FROM OtherAudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudienceMember AS member
        ON member.audience_id = tree.audience_id
)
-- Второй result set: конфликтующие занятия.
SELECT
    schedule.id AS schedule_id,
    COALESCE
    (
        NULLIF(LTRIM(RTRIM(series.[Name])), N''),
        CONCAT(N'Серия #', schedule.series_id)
    ) AS series_name,
    schedule.startDt AS start_dt,
    schedule.endDt AS end_dt,
    CASE
        WHEN @room_id IS NOT NULL AND schedule.room_id = @room_id THEN 1
        ELSE 0
    END AS room_conflict,
    teacherConflict.overlap_count AS teacher_overlap_count,
    studentConflict.overlap_count AS student_overlap_count,
    audienceConflict.overlap_count AS audience_overlap_count
FROM msu_sched.dbo.Schedule AS schedule
INNER JOIN msu_sched.dbo.Series AS series
    ON series.id = schedule.series_id
OUTER APPLY
(
    SELECT COUNT(*) AS overlap_count
    FROM OtherTeachers AS other
    INNER JOIN @TeacherIds AS selected
        ON selected.id = other.prepod_id
    WHERE other.schedule_id = schedule.id
) AS teacherConflict
OUTER APPLY
(
    SELECT COUNT(*) AS overlap_count
    FROM OtherStudents AS other
    INNER JOIN @CandidateStudents AS selected
        ON selected.student_id = other.student_id
    WHERE other.schedule_id = schedule.id
) AS studentConflict
OUTER APPLY
(
    SELECT COUNT(*) AS overlap_count
    FROM OtherAudienceTree AS other
    INNER JOIN @SelectedAudienceScopes AS selected
        ON selected.audience_id = other.audience_id
    WHERE other.schedule_id = schedule.id
) AS audienceConflict
WHERE @effective_timetable_id IS NOT NULL
  AND series.timetable_id = @effective_timetable_id
  AND ISNULL(schedule.is_cancelled, 0) = 0
  AND schedule.startDt < @end_dt
  AND schedule.endDt > @start_dt
  AND (@schedule_id IS NULL OR schedule.id <> @schedule_id)
  AND
  (
      (@room_id IS NOT NULL AND schedule.room_id = @room_id)
      OR teacherConflict.overlap_count > 0
      OR studentConflict.overlap_count > 0
      OR audienceConflict.overlap_count > 0
  )
ORDER BY schedule.startDt, schedule.id
OPTION (MAXRECURSION 0);
