SET NOCOUNT ON;

DECLARE @effective_academic_year NVARCHAR(20) = NULLIF(LTRIM(RTRIM(@academic_year)), N'');
DECLARE @effective_semester INT = @semester;
DECLARE @timetable_id INT = NULL;
DECLARE @period_start DATE = NULL;
DECLARE @period_end DATE = NULL;

IF @effective_academic_year IS NULL
BEGIN
    SELECT TOP (1)
        @effective_academic_year = t.academic_year
    FROM dbo.Timetable AS t
    INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
    WHERE f.NFirm = @faculty_id
      AND NULLIF(LTRIM(RTRIM(t.academic_year)), N'') IS NOT NULL
    ORDER BY t.academic_year DESC, t.id DESC;
END;

IF @effective_semester IS NULL
BEGIN
    SELECT TOP (1)
        @effective_semester = CASE
            WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2
            ELSE 1
        END
    FROM dbo.Timetable AS t
    INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
    WHERE f.NFirm = @faculty_id
      AND t.academic_year = @effective_academic_year
    ORDER BY t.id DESC;
END;

SELECT TOP (1)
    @timetable_id = t.id,
    @period_start = t.start_date,
    @period_end = t.end_date
FROM dbo.Timetable AS t
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
WHERE f.NFirm = @faculty_id
  AND t.academic_year = @effective_academic_year
  AND (
      (@effective_semester = 1 AND LOWER(t.period_name) NOT LIKE N'%весен%')
      OR (@effective_semester = 2 AND LOWER(t.period_name) LIKE N'%весен%')
  )
ORDER BY t.id DESC;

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

SELECT
    @effective_academic_year AS academic_year,
    @effective_semester AS semester,
    @timetable_id AS timetable_id,
    @period_start AS period_start,
    @period_end AS period_end;

SELECT DISTINCT
    t.academic_year,
    CASE WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2 ELSE 1 END AS semester
FROM dbo.Timetable AS t
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
WHERE f.NFirm = @faculty_id
  AND NULLIF(LTRIM(RTRIM(t.academic_year)), N'') IS NOT NULL
ORDER BY t.academic_year DESC, semester;

SELECT
    pn.[Number] AS pair_number,
    CONVERT(CHAR(5), xb.startTime, 108) AS start_time,
    CONVERT(CHAR(5), xb.endTime, 108) AS end_time
FROM dbo.x_BellSchema_ParaNum AS xb
INNER JOIN dbo.ParaNum AS pn ON pn.id = xb.paraNum_id
WHERE xb.bellSchema_id = 1
ORDER BY pn.[Number];

;WITH AudienceStudents AS (
    SELECT am.audience_id, am.student_id
    FROM dbo.AudienceMember AS am

    UNION

    SELECT ap.parent_audience_id, am.student_id
    FROM dbo.AudiencePart AS ap
    INNER JOIN dbo.AudienceMember AS am
        ON am.audience_id = ap.child_audience_id
),
AudienceCounts AS (
    SELECT audience_id, COUNT(*) AS student_count
    FROM AudienceStudents
    GROUP BY audience_id
),
FactRows AS (
    SELECT
        sc.id AS schedule_id,
        sc.series_id,
        s.[Name] AS series_name,
        sc.classType_id,
        NULLIF(LTRIM(RTRIM(p.[Name])), N'') AS teacher_name,
        ((DATEDIFF(DAY, CONVERT(DATE, '19000101', 112), CONVERT(DATE, sc.startDt)) % 7 + 7) % 7) AS day_of_week,
        sc.paraNum AS pair_number,
        CONVERT(CHAR(5), sc.startDt, 108) AS start_time,
        CONVERT(CHAR(5), sc.endDt, 108) AS end_time,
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
        COALESCE(ac.student_count, 0) AS student_count
    FROM dbo.Schedule AS sc
    INNER JOIN dbo.Series AS s ON s.id = sc.series_id
    INNER JOIN dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
    INNER JOIN dbo.Audience AS a ON a.id = xsa.audience_id
    LEFT JOIN dbo.Prepod AS p ON p.id = sc.prepod_id
    LEFT JOIN dbo.Room AS r ON r.id = sc.room_id
    LEFT JOIN AudienceCounts AS ac ON ac.audience_id = a.id
    WHERE s.timetable_id = @timetable_id
      AND COALESCE(a.is_active, 1) = 1
      AND (@week_start IS NULL OR (sc.startDt >= @week_start AND sc.startDt < @week_end))
)
SELECT
    MIN(schedule_id) AS schedule_id,
    series_id,
    series_name,
    classType_id,
    teacher_name,
    day_of_week,
    pair_number,
    start_time,
    end_time,
    room_name,
    MIN(week_number) AS start_week,
    MAX(week_number) AS end_week,
    CAST(0 AS INT) AS skip_weeks,
    audience_id,
    audience_name,
    student_count,
    COUNT(*) AS occurrence_count,
    MIN(lesson_date) AS first_lesson_date,
    MAX(lesson_date) AS last_lesson_date,
    CONVERT(BIT, MAX(CONVERT(INT, is_manual_override))) AS is_manual_override,
    MAX(manual_override_mask) AS manual_override_mask,
    MAX(lock_mask) AS lock_mask
FROM FactRows
WHERE day_of_week BETWEEN 0 AND 5
GROUP BY
    series_id,
    series_name,
    classType_id,
    teacher_name,
    day_of_week,
    pair_number,
    start_time,
    end_time,
    room_name,
    audience_id,
    audience_name,
    student_count
ORDER BY
    audience_name,
    day_of_week,
    pair_number,
    series_id;
