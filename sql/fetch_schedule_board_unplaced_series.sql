DECLARE @faculty_id int = 5;
DECLARE @timetable_id int = 2204;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @effective_timetable_id int = NULL;

SELECT TOP (1)
    @effective_timetable_id = timetable.id
FROM dbo.Timetable AS timetable
INNER JOIN dbo.Facultet AS faculty
    ON faculty.id = timetable.facultet_id
WHERE timetable.id = @timetable_id
  AND timetable.is_working = 1
  AND faculty.NFirm = @faculty_id;

CREATE TABLE #CandidateSeries
(
    series_id int NOT NULL PRIMARY KEY,
    series_name nvarchar(500) NULL,
    subject_name nvarchar(500) NULL,
    classType_id int NULL,
    lesson_type nvarchar(100) NOT NULL,
    subplan_id int NULL,
    subplan_name nvarchar(500) NULL,
    prepod_id int NULL,
    hoursLoad decimal(10, 2) NULL,
    weeks_count int NULL,
    room_id int NULL,
    room_name nvarchar(200) NULL
);

IF @effective_timetable_id IS NOT NULL
BEGIN
    INSERT INTO #CandidateSeries
    (
        series_id,
        series_name,
        subject_name,
        classType_id,
        lesson_type,
        subplan_id,
        subplan_name,
        prepod_id,
        hoursLoad,
        weeks_count,
        room_id,
        room_name
    )
    SELECT
        series.id,
        series.[Name],
        COALESCE(NULLIF(LTRIM(RTRIM(subject.[Name])), N''), series.[Name]),
        series.classType_id,
        CASE series.classType_id
            WHEN 1 THEN N'Лекция'
            WHEN 2 THEN N'Семинар'
            WHEN 3 THEN N'Лабораторная работа'
            WHEN 4 THEN N'Практикум'
            WHEN 5 THEN N'Зачёт'
            WHEN 6 THEN N'Экзамен'
            ELSE N'Занятие'
        END,
        series.subplan_id,
        CASE
            WHEN series.subplan_id IS NULL THEN N'Подплан не указан'
            ELSE CONCAT(N'Подплан #', series.subplan_id)
        END,
        series.prepod_id,
        CONVERT(decimal(10, 2), ISNULL(series.hoursLoad, 0)),
        ISNULL(series.weeks_count, 0),
        NULL,
        NULL
    FROM dbo.Series AS series
    LEFT JOIN dbo.Subject AS subject
        ON subject.id = series.subject_id
    WHERE series.timetable_id = @effective_timetable_id
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.SeriesSlot AS slot
          WHERE slot.series_id = series.id
            AND ISNULL(slot.is_active, 1) = 1
      )
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.Schedule AS schedule
          WHERE schedule.series_id = series.id
            AND ISNULL(schedule.is_cancelled, 0) = 0
      );

    IF COL_LENGTH(N'dbo.Series', N'room_id') IS NOT NULL
    BEGIN
        DECLARE @room_sql nvarchar(max) = N'
            UPDATE candidate
            SET room_id = series.room_id'
            + CASE
                WHEN COL_LENGTH(N'dbo.Series', N'room_name') IS NOT NULL
                    THEN N', room_name = series.room_name'
                ELSE N''
              END + N'
            FROM #CandidateSeries AS candidate
            INNER JOIN dbo.Series AS series
                ON series.id = candidate.series_id;';

        EXEC sp_executesql @room_sql;
    END;
END;

CREATE TABLE #AudienceStudent
(
    audience_id int NOT NULL,
    student_id int NOT NULL,
    PRIMARY KEY (audience_id, student_id)
);

;WITH AudienceTree AS
(
    SELECT
        link.audience_id AS root_audience_id,
        link.audience_id,
        CAST(N',' + CAST(link.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM dbo.x_Series_Audience AS link
    INNER JOIN #CandidateSeries AS candidate ON candidate.series_id = link.series_id

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #AudienceStudent (audience_id, student_id)
SELECT DISTINCT tree.root_audience_id, member.student_id
FROM AudienceTree AS tree
INNER JOIN dbo.AudienceMember AS member ON member.audience_id = tree.audience_id
OPTION (MAXRECURSION 50);

CREATE TABLE #AudienceStudyGroup
(
    audience_id int NOT NULL,
    group_id int NOT NULL,
    is_local_group bit NOT NULL,
    course_no int NULL,
    group_name nvarchar(200) NOT NULL,
    student_count int NOT NULL,
    PRIMARY KEY (audience_id, is_local_group, group_id)
);

;WITH AudienceTree AS
(
    SELECT
        link.audience_id AS root_audience_id,
        link.audience_id,
        CAST(N',' + CAST(link.audience_id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM dbo.x_Series_Audience AS link
    INNER JOIN #CandidateSeries AS candidate ON candidate.series_id = link.series_id

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #AudienceStudyGroup (audience_id, group_id, is_local_group, course_no, group_name, student_count)
SELECT
    tree.root_audience_id,
    groupLink.group_id,
    CAST(0 AS bit),
    COALESCE(MAX(groupAudience.course_no), MAX(rootAudience.course_no)),
    MAX(COALESCE(
        NULLIF(LTRIM(RTRIM(studentGroup.Group_Name)), N''),
        NULLIF(LTRIM(RTRIM(groupAudience.[Name])), N''),
        CONCAT(N'Группа #', groupLink.group_id)
    )),
    COUNT(DISTINCT entrant.PrK_Entrant)
FROM AudienceTree AS tree
INNER JOIN dbo.AudienceGroup AS groupLink ON groupLink.audience_id = tree.audience_id
INNER JOIN dbo.Audience AS rootAudience ON rootAudience.id = tree.root_audience_id
INNER JOIN dbo.Audience AS groupAudience ON groupAudience.id = tree.audience_id
LEFT JOIN NewStud.dbo.Group_Stud AS studentGroup
    ON studentGroup.NFirm = groupLink.nfirm
   AND studentGroup.PrK_Group_Stud = groupLink.group_id
   AND (
        groupLink.group_owner IS NULL
        OR LTRIM(RTRIM(groupLink.group_owner)) = N''
        OR CONVERT(nvarchar(40), studentGroup.Owner) = LTRIM(RTRIM(groupLink.group_owner))
   )
LEFT JOIN #AudienceStudent AS rootStudent
    ON rootStudent.audience_id = tree.root_audience_id
LEFT JOIN NewStud.dbo.Entrant AS entrant
    ON entrant.PrK_Entrant = rootStudent.student_id
   AND entrant.NFirm = groupLink.nfirm
   AND entrant.FK_Group_Stud = groupLink.group_id
   AND (
        groupLink.group_owner IS NULL
        OR LTRIM(RTRIM(groupLink.group_owner)) = N''
        OR CONVERT(nvarchar(40), entrant.Owner_Group) = LTRIM(RTRIM(groupLink.group_owner))
   )
WHERE rootAudience.AudienceType = N'virtual'
   OR (rootAudience.AudienceType IN (N'group', N'stream') AND groupAudience.AudienceType = N'group')
GROUP BY tree.root_audience_id, groupLink.group_id

UNION ALL

SELECT
    tree.root_audience_id,
    groupAudience.id,
    CAST(1 AS bit),
    COALESCE(groupAudience.course_no, MAX(rootAudience.course_no)),
    COALESCE(NULLIF(LTRIM(RTRIM(groupAudience.[Name])), N''), CONCAT(N'Группа #', groupAudience.id)),
    COALESCE(NULLIF(COUNT(DISTINCT member.student_id), 0), groupAudience.expected_count, 0)
FROM AudienceTree AS tree
INNER JOIN dbo.Audience AS rootAudience ON rootAudience.id = tree.root_audience_id
INNER JOIN dbo.Audience AS groupAudience ON groupAudience.id = tree.audience_id
LEFT JOIN dbo.AudienceMember AS member ON member.audience_id = groupAudience.id
WHERE rootAudience.AudienceType <> N'subgroup'
  AND groupAudience.AudienceType = N'group'
  AND NOT EXISTS (SELECT 1 FROM dbo.AudienceGroup AS link WHERE link.audience_id = groupAudience.id)
GROUP BY tree.root_audience_id, groupAudience.id, groupAudience.[Name], groupAudience.expected_count, groupAudience.course_no
OPTION (MAXRECURSION 50);

SELECT
    candidate.series_id,
    candidate.series_name,
    candidate.subject_name,
    candidate.lesson_type,
    candidate.subplan_name,
    teacher_list.teacher_ids,
    teacher_list.teacher_names,
    audience_list.audience_ids,
    audience_list.audience_names,
    study_group_list.study_groups,
    ISNULL(audience_counts.student_count, 0) AS student_count,
    candidate.room_id,
    candidate.room_name,
    candidate.hoursLoad AS hours_load,
    candidate.weeks_count,
    CONVERT(decimal(10, 2), candidate.hoursLoad * candidate.weeks_count) AS total_hours,
    CONVERT(decimal(10, 2), candidate.hoursLoad * candidate.weeks_count) AS remaining_hours,
    CAST(0 AS int) AS coverage_percent,
    NULLIF(
        CONCAT(
            CASE WHEN NULLIF(teacher_list.teacher_ids, N'') IS NULL THEN N'не выбран преподаватель' ELSE N'' END,
            CASE
                WHEN NULLIF(teacher_list.teacher_ids, N'') IS NULL
                 AND NULLIF(audience_list.audience_ids, N'') IS NULL THEN N'; '
                ELSE N''
            END,
            CASE WHEN NULLIF(audience_list.audience_ids, N'') IS NULL THEN N'не выбран состав слушателей' ELSE N'' END
        ),
        N''
    ) AS legacy_missing_reason,
    CASE
        WHEN NULLIF(audience_list.audience_ids, N'') IS NULL THEN N'Отсутствует состав слушателей'
        ELSE NULL
    END AS missing_reason
FROM #CandidateSeries AS candidate
OUTER APPLY
(
    SELECT
        STUFF((
            SELECT DISTINCT N',' + CONVERT(nvarchar(20), teacher_source.prepod_id)
            FROM
            (
                SELECT link.prepod_id
                FROM dbo.x_Prepod_Series AS link
                WHERE link.series_id = candidate.series_id

                UNION

                SELECT candidate.prepod_id
            ) AS teacher_source
            WHERE teacher_source.prepod_id IS NOT NULL
            FOR XML PATH(N''), TYPE
        ).value(N'.', N'nvarchar(max)'), 1, 1, N'') AS teacher_ids,
        STUFF((
            SELECT DISTINCT N'||' + NULLIF(LTRIM(RTRIM(prepod.[Name])), N'')
            FROM
            (
                SELECT link.prepod_id
                FROM dbo.x_Prepod_Series AS link
                WHERE link.series_id = candidate.series_id

                UNION

                SELECT candidate.prepod_id
            ) AS teacher_source
            INNER JOIN dbo.Prepod AS prepod
                ON prepod.id = teacher_source.prepod_id
            WHERE teacher_source.prepod_id IS NOT NULL
              AND NULLIF(LTRIM(RTRIM(prepod.[Name])), N'') IS NOT NULL
            FOR XML PATH(N''), TYPE
        ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS teacher_names
) AS teacher_list
OUTER APPLY
(
    SELECT
        STUFF((
            SELECT DISTINCT N',' + CONVERT(nvarchar(20), link.audience_id)
            FROM dbo.x_Series_Audience AS link
            WHERE link.series_id = candidate.series_id
              AND link.audience_id IS NOT NULL
            FOR XML PATH(N''), TYPE
        ).value(N'.', N'nvarchar(max)'), 1, 1, N'') AS audience_ids,
        STUFF((
            SELECT DISTINCT
                N'||' + COALESCE(
                    NULLIF(LTRIM(RTRIM(audience.[Name])), N''),
                    NULLIF(LTRIM(RTRIM(audience.[ShortName])), N''),
                    CONCAT(N'Состав #', audience.id)
                )
            FROM dbo.x_Series_Audience AS link
            INNER JOIN dbo.Audience AS audience
                ON audience.id = link.audience_id
            WHERE link.series_id = candidate.series_id
              AND link.audience_id IS NOT NULL
            FOR XML PATH(N''), TYPE
        ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS audience_names
) AS audience_list
OUTER APPLY
(
    SELECT STUFF((
        SELECT
            N'||' + CONVERT(nvarchar(20), source.group_id)
            + N'~' + REPLACE(REPLACE(source.group_name, N'~', N' '), N'||', N' ')
            + N'~' + CONVERT(nvarchar(20), source.student_count)
            + N'~' + CONVERT(nvarchar(20), source.audience_id)
            + N'~' + CONVERT(nvarchar(1), source.is_local_group)
            + N'~' + COALESCE(CONVERT(nvarchar(12), source.course_no), N'')
        FROM
        (
            SELECT DISTINCT
                projection.group_id,
                projection.is_local_group,
                projection.course_no,
                projection.group_name,
                projection.student_count,
                projection.audience_id
            FROM dbo.x_Series_Audience AS link
            INNER JOIN #AudienceStudyGroup AS projection
                ON projection.audience_id = link.audience_id
            WHERE link.series_id = candidate.series_id
        ) AS source
        ORDER BY source.group_name, source.group_id, source.is_local_group, source.audience_id
        FOR XML PATH(N''), TYPE
    ).value(N'.', N'nvarchar(max)'), 1, 2, N'') AS study_groups
) AS study_group_list
OUTER APPLY
(
    SELECT COUNT(DISTINCT audience_student.student_id) AS student_count
    FROM dbo.x_Series_Audience AS link
    INNER JOIN #AudienceStudent AS audience_student
        ON audience_student.audience_id = link.audience_id
    WHERE link.series_id = candidate.series_id
) AS audience_counts
ORDER BY
    candidate.subject_name,
    candidate.lesson_type,
    candidate.series_id;

DROP TABLE #AudienceStudent;
DROP TABLE #AudienceStudyGroup;
DROP TABLE #CandidateSeries;
