DECLARE @faculty_id int = 5;
DECLARE @timetable_id int = 2204;
DECLARE @series_id int = 1201;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

SELECT TOP (1)
    series.id AS series_id,
    series.row_version AS series_row_version,
    series.timetable_id,
    series.classType_id,
    series.prepod_id,
    series.hoursLoad,
    timetable.academic_year,
    timetable.period_name
FROM dbo.Series AS series
INNER JOIN dbo.Timetable AS timetable
    ON timetable.id = series.timetable_id
   AND timetable.id = @timetable_id
   AND timetable.is_working = 1
INNER JOIN dbo.Facultet AS faculty
    ON faculty.id = timetable.facultet_id
   AND faculty.NFirm = @faculty_id
WHERE series.id = @series_id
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

IF COL_LENGTH(N'dbo.Series', N'weeks_count') IS NOT NULL
BEGIN
    DECLARE @bell_schema_expression nvarchar(max) =
        CASE
            WHEN OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL THEN N'COALESCE((
                SELECT TOP (1) link.bell_schema_id
                FROM dbo.TimetableBellSchema AS link
                WHERE link.timetable_id = source_series.timetable_id
                ORDER BY link.is_default DESC, link.sort_order, link.bell_schema_id
            ), source_series.bellSchema_id)'
            ELSE N'source_series.bellSchema_id'
        END;

    DECLARE @metadata_sql nvarchar(max) = N'
        SELECT TOP (1)
            weeks_count,
            start_date,
            end_date,
            ' + @bell_schema_expression + N' AS bellSchema_id,
            ' + CASE
                    WHEN COL_LENGTH(N'dbo.Series', N'start_week') IS NOT NULL THEN N'start_week'
                    ELSE N'CAST(NULL AS int) AS start_week'
                END + N',
            ' + CASE
                    WHEN COL_LENGTH(N'dbo.Series', N'skip_weeks') IS NOT NULL THEN N'skip_weeks'
                    ELSE N'CAST(NULL AS tinyint) AS skip_weeks'
                END + N',
            ' + CASE
                    WHEN COL_LENGTH(N'dbo.Series', N'room_id') IS NOT NULL THEN N'room_id'
                    ELSE N'CAST(NULL AS int) AS room_id'
                END + N',
            ' + CASE
                    WHEN COL_LENGTH(N'dbo.Series', N'room_name') IS NOT NULL THEN N'room_name'
                    ELSE N'CAST(NULL AS nvarchar(200)) AS room_name'
                END + N'
        FROM dbo.Series AS source_series
        WHERE source_series.id = @series_id;';

    EXEC sp_executesql
        @metadata_sql,
        N'@series_id int',
        @series_id = @series_id;
END
ELSE
BEGIN
    SELECT
        CAST(NULL AS int) AS weeks_count,
        CAST(NULL AS date) AS start_date,
        CAST(NULL AS date) AS end_date,
        CAST(NULL AS int) AS bellSchema_id,
        CAST(NULL AS int) AS start_week,
        CAST(NULL AS tinyint) AS skip_weeks,
        CAST(NULL AS int) AS room_id,
        CAST(NULL AS nvarchar(200)) AS room_name;
END;

SELECT DISTINCT teacher_source.prepod_id
FROM
(
    SELECT link.prepod_id
    FROM dbo.x_Prepod_Series AS link
    WHERE link.series_id = @series_id

    UNION

    SELECT series.prepod_id
    FROM dbo.Series AS series
    WHERE series.id = @series_id
) AS teacher_source
WHERE teacher_source.prepod_id IS NOT NULL
ORDER BY teacher_source.prepod_id;

SELECT DISTINCT link.audience_id
FROM dbo.x_Series_Audience AS link
WHERE link.series_id = @series_id
  AND link.audience_id IS NOT NULL
ORDER BY link.audience_id;
