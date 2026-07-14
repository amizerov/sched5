SET NOCOUNT ON;

DECLARE @effective_academic_year NVARCHAR(20) = NULLIF(LTRIM(RTRIM(@academic_year)), N'');

IF @effective_academic_year IS NULL
BEGIN
    SELECT TOP (1)
        @effective_academic_year = t.academic_year
    FROM dbo.Timetable AS t
    INNER JOIN dbo.Facultet AS f
        ON f.id = t.facultet_id
    WHERE f.NFirm = @faculty_id
      AND NULLIF(LTRIM(RTRIM(t.academic_year)), N'') IS NOT NULL
    ORDER BY t.academic_year DESC, t.id DESC;
END;

DECLARE @effective_semester INT = @semester;

IF @effective_semester IS NULL
BEGIN
    SELECT TOP (1)
        @effective_semester = CASE
            WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2
            ELSE 1
        END
    FROM dbo.Timetable AS t
    INNER JOIN dbo.Facultet AS f
        ON f.id = t.facultet_id
    WHERE f.NFirm = @faculty_id
      AND t.academic_year = @effective_academic_year
    ORDER BY t.id DESC;
END;

SELECT
    @effective_academic_year AS academic_year,
    @effective_semester AS semester;

SELECT DISTINCT
    t.academic_year,
    CASE
        WHEN LOWER(t.period_name) LIKE N'%весен%' THEN 2
        ELSE 1
    END AS semester
FROM dbo.Timetable AS t
INNER JOIN dbo.Facultet AS f
    ON f.id = t.facultet_id
WHERE f.NFirm = @faculty_id
  AND NULLIF(LTRIM(RTRIM(t.academic_year)), N'') IS NOT NULL
ORDER BY t.academic_year DESC, semester;

SELECT
    pn.[Number] AS pair_number,
    CONVERT(CHAR(5), xb.startTime, 108) AS start_time,
    CONVERT(CHAR(5), xb.endTime, 108) AS end_time
FROM dbo.x_BellSchema_ParaNum AS xb
INNER JOIN dbo.ParaNum AS pn
    ON pn.id = xb.paraNum_id
WHERE xb.bellSchema_id = 1
ORDER BY pn.[Number];

;WITH AudienceStudents AS (
    SELECT
        am.audience_id,
        am.student_id
    FROM dbo.AudienceMember AS am

    UNION

    SELECT
        ap.parent_audience_id AS audience_id,
        am.student_id
    FROM dbo.AudiencePart AS ap
    INNER JOIN dbo.AudienceMember AS am
        ON am.audience_id = ap.child_audience_id
),
AudienceCounts AS (
    SELECT
        audience_id,
        COUNT(*) AS student_count
    FROM AudienceStudents
    GROUP BY audience_id
),
MatchedSeries AS (
    SELECT DISTINCT
        s.id,
        s.[Name],
        s.classType_id,
        s.prepod_id
    FROM dbo.Series AS s
    INNER JOIN dbo.Timetable AS t
        ON t.id = s.timetable_id
    INNER JOIN dbo.Facultet AS f
        ON f.id = t.facultet_id
    WHERE f.NFirm = @faculty_id
      AND t.academic_year = @effective_academic_year
      AND (
          (@effective_semester = 1 AND LOWER(t.period_name) NOT LIKE N'%весен%')
          OR (@effective_semester = 2 AND LOWER(t.period_name) LIKE N'%весен%')
      )
)
SELECT
    ms.id AS series_id,
    ms.[Name] AS series_name,
    ms.classType_id,
    NULLIF(LTRIM(RTRIM(p.[Name])), N'') AS teacher_name,
    ss.day_of_week,
    COALESCE(pn.[Number], ss.slot_index + 1) AS pair_number,
    CONVERT(CHAR(5), ss.start_time, 108) AS start_time,
    CONVERT(CHAR(5), ss.end_time, 108) AS end_time,
    NULLIF(LTRIM(RTRIM(ss.room_name)), N'') AS room_name,
    COALESCE(ss.start_week, 1) AS start_week,
    ss.end_week AS end_week,
    COALESCE(ss.skip_weeks, 0) AS skip_weeks,
    a.id AS audience_id,
    COALESCE(
        NULLIF(LTRIM(RTRIM(a.[Name])), N''),
        NULLIF(LTRIM(RTRIM(a.[ShortName])), N''),
        CONCAT(N'Состав #', a.id)
    ) AS audience_name,
    COALESCE(ac.student_count, 0) AS student_count
FROM MatchedSeries AS ms
INNER JOIN dbo.SeriesSlot AS ss
    ON ss.series_id = ms.id
   AND ss.is_active = 1
INNER JOIN dbo.x_Series_Audience AS xsa
    ON xsa.series_id = ms.id
INNER JOIN dbo.Audience AS a
    ON a.id = xsa.audience_id
LEFT JOIN dbo.Prepod AS p
    ON p.id = ms.prepod_id
LEFT JOIN dbo.ParaNum AS pn
    ON pn.id = ss.paraNum_id
LEFT JOIN AudienceCounts AS ac
    ON ac.audience_id = a.id
WHERE COALESCE(a.is_active, 1) = 1
  AND (
      @week IS NULL
      OR (
          @week >= COALESCE(ss.start_week, 1)
          AND (
              COALESCE(
                  ss.end_week,
                  @week
              ) >= @week
          )
          AND (
              (@week - COALESCE(ss.start_week, 1))
              % (COALESCE(ss.skip_weeks, 0) + 1)
          ) = 0
      )
  )
ORDER BY
    a.[Name],
    ss.day_of_week,
    COALESCE(pn.[Number], ss.slot_index + 1),
    ms.id;
