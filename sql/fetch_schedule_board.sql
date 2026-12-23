SET NOCOUNT ON;

DECLARE @effective_academic_year NVARCHAR(20) = NULLIF(LTRIM(RTRIM(@academic_year)), N'');
DECLARE @effective_semester INT = @semester;
DECLARE @requested_timetable_id INT = @timetable_id;
DECLARE @effective_timetable_id INT = NULL;
DECLARE @effective_facultet_id INT = NULL;
DECLARE @period_start DATE = NULL;
DECLARE @period_end DATE = NULL;

SELECT TOP (1)
    @effective_timetable_id = t.id,
    @effective_facultet_id = t.facultet_id,
    @effective_academic_year = t.academic_year,
    @effective_semester = CASE
        WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2
        ELSE 1
    END,
    @period_start = t.start_date,
    @period_end = t.end_date
FROM dbo.Timetable AS t
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
WHERE t.id = @requested_timetable_id
  AND f.NFirm = @faculty_id
  AND t.is_working = 1;

DECLARE @first_monday DATE = CASE
    WHEN @period_start IS NULL THEN NULL
    ELSE DATEADD(
        DAY,
        -((DATEDIFF(DAY, CONVERT(DATE, '19000101', 112), @period_start) % 7 + 7) % 7),
        @period_start
    )
END;
DECLARE @week_start DATE = CASE
    WHEN @week IS NULL OR @first_monday IS NULL THEN NULL
    ELSE DATEADD(DAY, (@week - 1) * 7, @first_monday)
END;
DECLARE @week_end DATE = CASE
    WHEN @week_start IS NULL THEN NULL
    ELSE DATEADD(DAY, 7, @week_start)
END;

DECLARE @board_bell_schema_id INT = NULL;
IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    DECLARE @bell_sql NVARCHAR(MAX) = N'
      SELECT TOP (1) @resolved = bell_schema_id
      FROM dbo.TimetableBellSchema
      WHERE timetable_id = @timetable_id
        AND EXISTS (SELECT 1 FROM dbo.BellSchema WHERE id = bell_schema_id AND facultet_id = @effective_facultet_id)
      ORDER BY is_default DESC, sort_order, bell_schema_id;';
    EXEC sp_executesql @bell_sql,
      N'@timetable_id INT, @effective_facultet_id INT, @resolved INT OUTPUT',
      @timetable_id = @effective_timetable_id,
      @effective_facultet_id = @effective_facultet_id,
      @resolved = @board_bell_schema_id OUTPUT;
END;
IF @bell_schema_id IS NOT NULL
   AND EXISTS (
       SELECT 1
       FROM dbo.BellSchema AS requested_schema
       WHERE requested_schema.id = @bell_schema_id
         AND requested_schema.facultet_id = @effective_facultet_id
   )
   AND (
       OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NULL
       OR EXISTS (
           SELECT 1
           FROM dbo.TimetableBellSchema AS requested_link
           WHERE requested_link.timetable_id = @effective_timetable_id
             AND requested_link.bell_schema_id = @bell_schema_id
       )
   )
BEGIN
    SET @board_bell_schema_id = @bell_schema_id;
END;

SELECT
    @effective_academic_year AS academic_year,
    @effective_semester AS semester,
    @effective_timetable_id AS timetable_id,
    @period_start AS period_start,
    @period_end AS period_end,
    @board_bell_schema_id AS bell_schema_id;

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    SELECT
        bs.id,
        bs.[Name] AS name,
        bs.[Description] AS description,
        CONVERT(bit, CASE WHEN link.is_default = 1 THEN 1 ELSE 0 END) AS is_default
    FROM dbo.TimetableBellSchema AS link
    INNER JOIN dbo.BellSchema AS bs ON bs.id = link.bell_schema_id
    WHERE link.timetable_id = @effective_timetable_id
      AND bs.facultet_id = @effective_facultet_id
    ORDER BY link.is_default DESC, link.sort_order, bs.id;
END
ELSE
BEGIN
    SELECT
        bs.id,
        bs.[Name] AS name,
        bs.[Description] AS description,
        CONVERT(bit, CASE WHEN bs.id = @board_bell_schema_id THEN 1 ELSE 0 END) AS is_default
    FROM dbo.BellSchema AS bs
    WHERE bs.facultet_id = @effective_facultet_id
    ORDER BY bs.id;
END;

SELECT DISTINCT
    t.academic_year,
    CASE WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2 ELSE 1 END AS semester
FROM dbo.Timetable AS t
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
WHERE t.id = @effective_timetable_id
  AND f.NFirm = @faculty_id
  AND NULLIF(LTRIM(RTRIM(t.academic_year)), N'') IS NOT NULL
ORDER BY t.academic_year DESC, semester;

SELECT
    pn.[Number] AS pair_number,
    CONVERT(CHAR(5), xb.startTime, 108) AS start_time,
    CONVERT(CHAR(5), xb.endTime, 108) AS end_time
FROM dbo.x_BellSchema_ParaNum AS xb
INNER JOIN dbo.ParaNum AS pn ON pn.id = xb.paraNum_id
WHERE xb.bellSchema_id = @board_bell_schema_id
ORDER BY pn.[Number];

;WITH RelevantSchedules AS (
    SELECT schedule.*
    FROM dbo.Schedule AS schedule
    INNER JOIN dbo.Series AS series ON series.id = schedule.series_id
    WHERE series.timetable_id = @effective_timetable_id
      AND ISNULL(schedule.is_cancelled, 0) = 0
      AND (
        @week_start IS NULL
        OR (schedule.startDt >= @week_start AND schedule.startDt < @week_end)
      )
),
RelevantAudiences AS (
    SELECT DISTINCT link.audience_id
    FROM RelevantSchedules AS schedule
    INNER JOIN dbo.x_Schedule_Audience AS link ON link.schedule_id = schedule.id
),
AudienceTree AS (
    SELECT
        audience.id AS root_audience_id,
        audience.id AS audience_id,
        CAST(N',' + CAST(audience.id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM dbo.Audience AS audience
    INNER JOIN RelevantAudiences AS relevant ON relevant.audience_id = audience.id

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
),
AudienceStudents AS (
    SELECT tree.root_audience_id AS audience_id, member.student_id
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudienceMember AS member ON member.audience_id = tree.audience_id
),
AudienceCounts AS (
    SELECT audience_id, COUNT(*) AS student_count
    FROM AudienceStudents
    GROUP BY audience_id
),
AudienceStudyGroups AS (
    SELECT
        tree.root_audience_id AS audience_id,
        groupLink.group_id,
        CAST(0 AS bit) AS is_local_group,
        COALESCE(MAX(groupAudience.course_no), MAX(rootAudience.course_no)) AS course_no,
        MAX(COALESCE(
            NULLIF(LTRIM(RTRIM(studentGroup.Group_Name)), N''),
            NULLIF(LTRIM(RTRIM(groupAudience.[Name])), N''),
            CONCAT(N'Группа #', groupLink.group_id)
        )) AS group_name,
        COUNT(DISTINCT entrant.PrK_Entrant) AS student_count
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudienceGroup AS groupLink
        ON groupLink.audience_id = tree.audience_id
    INNER JOIN dbo.Audience AS rootAudience ON rootAudience.id = tree.root_audience_id
    INNER JOIN dbo.Audience AS groupAudience
        ON groupAudience.id = tree.audience_id
    LEFT JOIN NewStud.dbo.Group_Stud AS studentGroup
        ON studentGroup.NFirm = groupLink.nfirm
       AND studentGroup.PrK_Group_Stud = groupLink.group_id
       AND (
            groupLink.group_owner IS NULL
            OR LTRIM(RTRIM(groupLink.group_owner)) = N''
            OR CONVERT(nvarchar(40), studentGroup.Owner) = LTRIM(RTRIM(groupLink.group_owner))
       )
    LEFT JOIN AudienceStudents AS rootStudent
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
),
ScheduleTeacherRows AS (
    SELECT
        link.schedule_id,
        prepod.id AS teacher_id,
        NULLIF(LTRIM(RTRIM(prepod.[Name])), N'') AS teacher_name
    FROM RelevantSchedules AS schedule
    INNER JOIN dbo.x_Schedule_Prepod AS link ON link.schedule_id = schedule.id
    INNER JOIN dbo.Prepod AS prepod ON prepod.id = link.prepod_id

    UNION ALL

    SELECT
        schedule.id AS schedule_id,
        prepod.id AS teacher_id,
        NULLIF(LTRIM(RTRIM(prepod.[Name])), N'') AS teacher_name
    FROM RelevantSchedules AS schedule
    INNER JOIN dbo.Prepod AS prepod ON prepod.id = schedule.prepod_id
    WHERE NOT EXISTS (
        SELECT 1
        FROM dbo.x_Schedule_Prepod AS link
        WHERE link.schedule_id = schedule.id
    )
),
FactRows AS (
    SELECT
        sc.id AS schedule_id,
        sc.row_version,
        sc.series_id,
        sc.series_slot_id,
        s.[Name] AS series_name,
        CASE
            WHEN ss.skip_weeks = 1 AND ss.start_week > 0
                THEN CASE WHEN ss.start_week % 2 = 1 THEN 1 ELSE 2 END
            ELSE 0
        END AS week_parity,
        ISNULL(ss.skip_weeks, 0) AS skip_weeks,
        sc.classType_id,
        teacher.teacher_id,
        teacher.teacher_name,
        ((DATEDIFF(DAY, CONVERT(DATE, '19000101', 112), CONVERT(DATE, sc.startDt)) % 7 + 7) % 7) AS day_of_week,
        sc.paraNum AS pair_number,
        CONVERT(CHAR(5), sc.startDt, 108) AS start_time,
        CONVERT(CHAR(5), sc.endDt, 108) AS end_time,
        sc.room_id,
        COALESCE(
            NULLIF(LTRIM(RTRIM(sc.room_name)), N''),
            NULLIF(LTRIM(RTRIM(r.[Number])), N'')
        ) AS room_name,
        CONVERT(DATE, sc.startDt) AS lesson_date,
        CASE
            WHEN @first_monday IS NULL THEN NULL
            ELSE (DATEDIFF(DAY, @first_monday, CONVERT(DATE, sc.startDt)) / 7) + 1
        END AS week_number,
        sc.is_manual_override,
        sc.manual_override_mask,
        sc.lock_mask,
        xsa.audience_id,
        COALESCE(
            NULLIF(LTRIM(RTRIM(a.[Name])), N''),
            NULLIF(LTRIM(RTRIM(a.[ShortName])), N''),
            CONCAT(N'Состав #', a.id)
        ) AS audience_name,
        a.AudienceType AS audience_type,
        COALESCE(a.course_no, parentGroup.course_no) AS audience_course_no,
        COALESCE(parentGroup.[Name], legacy.parent_name) AS subgroup_parent_name,
        COALESCE(ac.student_count, 0) AS student_count,
        studyGroup.group_id AS study_group_id,
        studyGroup.is_local_group AS study_group_is_local,
        studyGroup.course_no AS study_group_course_no,
        studyGroup.group_name AS study_group_name,
        studyGroup.student_count AS study_group_student_count
    FROM RelevantSchedules AS sc
    INNER JOIN dbo.Series AS s ON s.id = sc.series_id
    LEFT JOIN dbo.SeriesSlot AS ss ON ss.id = sc.series_slot_id
    INNER JOIN dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
    INNER JOIN dbo.Audience AS a ON a.id = xsa.audience_id
    LEFT JOIN dbo.Audience AS parentGroup
        ON a.AudienceType = N'subgroup' AND parentGroup.id = a.parent_audience_id AND parentGroup.AudienceType = N'group'
    OUTER APPLY (
        SELECT CASE WHEN COUNT(*) = 1 THEN MAX(candidate.[Name]) END AS parent_name
        FROM dbo.Audience AS candidate
        WHERE a.AudienceType = N'group' AND a.source_system = N'manual' AND a.parent_audience_id IS NULL
          AND CHARINDEX(N'_', a.[Name]) > 1
          AND candidate.[Name] = LEFT(a.[Name], CHARINDEX(N'_', a.[Name] + N'_') - 1)
          AND candidate.[Name] NOT LIKE N'%[^0-9]%'
          AND SUBSTRING(a.[Name], CHARINDEX(N'_', a.[Name]) + 1, 200) <> N''
          AND SUBSTRING(a.[Name], CHARINDEX(N'_', a.[Name]) + 1, 200) NOT LIKE N'%[^0-9]%'
          AND candidate.AudienceType = N'group' AND candidate.is_active = 1
          AND candidate.faculty_id = a.faculty_id
          AND candidate.timetable_id = a.timetable_id
          AND candidate.course_no = a.course_no
          AND NOT EXISTS (SELECT 1 FROM dbo.AudienceGroup AS link WHERE link.audience_id = a.id)
          AND NOT EXISTS (SELECT 1 FROM dbo.AudiencePart AS part WHERE part.child_audience_id = a.id)
    ) AS legacy
    LEFT JOIN ScheduleTeacherRows AS teacher ON teacher.schedule_id = sc.id
    LEFT JOIN dbo.Room AS r ON r.id = sc.room_id
    LEFT JOIN AudienceCounts AS ac ON ac.audience_id = a.id
    LEFT JOIN AudienceStudyGroups AS studyGroup ON studyGroup.audience_id = a.id
    WHERE COALESCE(a.is_active, 1) = 1
)
SELECT
    MIN(schedule_id) AS schedule_id,
    series_id,
    series_slot_id,
    series_name,
    classType_id,
    teacher_id,
    teacher_name,
    day_of_week,
    pair_number,
    start_time,
    end_time,
    room_id,
    room_name,
    MIN(week_number) AS start_week,
    MAX(week_number) AS end_week,
    MAX(week_parity) AS week_parity,
    MAX(skip_weeks) AS skip_weeks,
    STRING_AGG(
        CONCAT(
            schedule_id,
            N'|',
            CONVERT(VARCHAR(16), CONVERT(VARBINARY(8), row_version), 2),
            N'|',
            CONVERT(CHAR(10), lesson_date, 23)
        ),
        N','
    ) AS schedule_refs,
    audience_id,
    audience_name,
    audience_type,
    audience_course_no,
    subgroup_parent_name,
    student_count,
    study_group_id,
    study_group_is_local,
    study_group_course_no,
    study_group_name,
    study_group_student_count,
    COUNT(*) AS occurrence_count,
    MIN(lesson_date) AS first_lesson_date,
    MAX(lesson_date) AS last_lesson_date,
    is_manual_override,
    MAX(manual_override_mask) AS manual_override_mask,
    MAX(lock_mask) AS lock_mask
FROM FactRows
WHERE day_of_week BETWEEN 0 AND 5
GROUP BY
    series_id,
    series_slot_id,
    series_name,
    classType_id,
    teacher_id,
    teacher_name,
    day_of_week,
    pair_number,
    start_time,
    end_time,
    room_id,
    room_name,
    is_manual_override,
    audience_id,
    audience_name,
    audience_type,
    audience_course_no,
    subgroup_parent_name,
    student_count,
    study_group_id,
    study_group_is_local,
    study_group_course_no,
    study_group_name,
    study_group_student_count
ORDER BY
    audience_name,
    day_of_week,
    pair_number,
    series_id;
