/*
  Регулярные клетки, занятые студентами выбранных составов.

  Первый result set возвращает атомарную занятость по каждому SeriesSlot.
  Второй result set возвращает занятых студентов и источник занятости для подсказки.
*/

DECLARE @timetable_id INT = 2204;
DECLARE @audience_ids_xml NVARCHAR(MAX) = N'<ids><audience id="123" /></ids>';
DECLARE @exclude_series_id INT = NULL;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @audience_document XML = CONVERT(XML, @audience_ids_xml);
DECLARE @timetable_start_date DATE;
DECLARE @timetable_end_date DATE;

SELECT
    @timetable_start_date = timetable.start_date,
    @timetable_end_date = timetable.end_date
FROM dbo.Timetable AS timetable
WHERE timetable.id = @timetable_id;

DECLARE @SelectedAudienceIds TABLE
(
    audience_id INT NOT NULL PRIMARY KEY
);

DECLARE @SelectedAudienceScopes TABLE
(
    audience_id INT NOT NULL PRIMARY KEY
);

INSERT INTO @SelectedAudienceIds (audience_id)
SELECT DISTINCT
    CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)'))
FROM @audience_document.nodes('/ids/audience') AS audience(node)
WHERE CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

CREATE TABLE #SelectedStudents
(
    student_id INT NOT NULL PRIMARY KEY
);

;WITH SelectedAudienceTree AS
(
    SELECT
        selected.audience_id,
        CAST(
            N'/' + CONVERT(NVARCHAR(20), selected.audience_id) + N'/'
            AS NVARCHAR(MAX)
        ) AS audience_path
    FROM @SelectedAudienceIds AS selected
    INNER JOIN dbo.Audience AS audience
        ON audience.id = selected.audience_id
       AND audience.is_active = 1

    UNION ALL

    SELECT
        child.id AS audience_id,
        CAST(
            parent.audience_path
            + CONVERT(NVARCHAR(20), child.id)
            + N'/'
            AS NVARCHAR(MAX)
        ) AS audience_path
    FROM SelectedAudienceTree AS parent
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = parent.audience_id
    INNER JOIN dbo.Audience AS child
        ON child.id = part.child_audience_id
       AND child.is_active = 1
    WHERE parent.audience_path NOT LIKE
          N'%/' + CONVERT(NVARCHAR(20), child.id) + N'/%'
)
INSERT INTO @SelectedAudienceScopes (audience_id)
SELECT DISTINCT tree.audience_id
FROM SelectedAudienceTree AS tree
OPTION (MAXRECURSION 100);

INSERT INTO #SelectedStudents (student_id)
SELECT DISTINCT member.student_id
FROM @SelectedAudienceScopes AS scope
INNER JOIN dbo.AudienceMember AS member
    ON member.audience_id = scope.audience_id
WHERE @timetable_start_date IS NOT NULL
  AND @timetable_end_date IS NOT NULL
  AND (
        member.valid_from IS NULL
        OR CONVERT(DATE, member.valid_from) <= @timetable_end_date
      )
  AND (
        member.valid_to IS NULL
        OR CONVERT(DATE, member.valid_to) >= @timetable_start_date
      );

CREATE TABLE #StudentOccupancy
(
    source_slot_id INT NOT NULL,
    day_of_week TINYINT NOT NULL,
    slot_index TINYINT NOT NULL,
    para_num INT NULL,
    start_time TIME(0) NOT NULL,
    end_time TIME(0) NOT NULL,
    start_week INT NULL,
    end_week INT NULL,
    skip_weeks TINYINT NULL,
    series_id INT NOT NULL,
    series_name NVARCHAR(200) NOT NULL,
    root_audience_id INT NOT NULL,
    student_id INT NULL
);

;WITH ExistingSeriesAudienceTree AS
(
    SELECT
        series.id AS series_id,
        series.Name AS series_name,
        link.audience_id AS root_audience_id,
        audience.id AS audience_id,
        CAST(
            N'/' + CONVERT(NVARCHAR(20), audience.id) + N'/'
            AS NVARCHAR(MAX)
        ) AS audience_path
    FROM dbo.Series AS series
    INNER JOIN dbo.x_Series_Audience AS link
        ON link.series_id = series.id
    INNER JOIN dbo.Audience AS audience
        ON audience.id = link.audience_id
       AND audience.is_active = 1
    WHERE series.timetable_id = @timetable_id
      AND (
            @exclude_series_id IS NULL
            OR series.id <> @exclude_series_id
          )

    UNION ALL

    SELECT
        parent.series_id,
        parent.series_name,
        parent.root_audience_id,
        child.id AS audience_id,
        CAST(
            parent.audience_path
            + CONVERT(NVARCHAR(20), child.id)
            + N'/'
            AS NVARCHAR(MAX)
        ) AS audience_path
    FROM ExistingSeriesAudienceTree AS parent
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = parent.audience_id
    INNER JOIN dbo.Audience AS child
        ON child.id = part.child_audience_id
       AND child.is_active = 1
    WHERE parent.audience_path NOT LIKE
          N'%/' + CONVERT(NVARCHAR(20), child.id) + N'/%'
),
ExistingSeriesStudents AS
(
    SELECT DISTINCT
        tree.series_id,
        tree.series_name,
        tree.root_audience_id,
        member.student_id
    FROM ExistingSeriesAudienceTree AS tree
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = tree.audience_id
    WHERE (
            member.valid_from IS NULL
            OR CONVERT(DATE, member.valid_from) <= @timetable_end_date
          )
      AND (
            member.valid_to IS NULL
            OR CONVERT(DATE, member.valid_to) >= @timetable_start_date
          )
),
ExistingSeriesScopeConflicts AS
(
    SELECT DISTINCT
        tree.series_id,
        tree.series_name,
        tree.root_audience_id
    FROM ExistingSeriesAudienceTree AS tree
    INNER JOIN @SelectedAudienceScopes AS selected
        ON selected.audience_id = tree.audience_id
)
INSERT INTO #StudentOccupancy
(
    source_slot_id,
    day_of_week,
    slot_index,
    para_num,
    start_time,
    end_time,
    start_week,
    end_week,
    skip_weeks,
    series_id,
    series_name,
    root_audience_id,
    student_id
)
SELECT DISTINCT
    slot.id,
    slot.day_of_week,
    slot.slot_index,
    slot.para_num,
    slot.start_time,
    slot.end_time,
    slot.start_week,
    slot.end_week,
    slot.skip_weeks,
    existing.series_id,
    existing.series_name,
    existing.root_audience_id,
    existing.student_id
FROM #SelectedStudents AS selected
INNER JOIN ExistingSeriesStudents AS existing
    ON existing.student_id = selected.student_id
INNER JOIN dbo.SeriesSlot AS slot
    ON slot.series_id = existing.series_id
   AND slot.is_active = 1

UNION

SELECT DISTINCT
    slot.id,
    slot.day_of_week,
    slot.slot_index,
    slot.para_num,
    slot.start_time,
    slot.end_time,
    slot.start_week,
    slot.end_week,
    slot.skip_weeks,
    existing.series_id,
    existing.series_name,
    existing.root_audience_id,
    CAST(NULL AS INT) AS student_id
FROM ExistingSeriesScopeConflicts AS existing
INNER JOIN dbo.SeriesSlot AS slot
    ON slot.series_id = existing.series_id
   AND slot.is_active = 1
OPTION (MAXRECURSION 100);

DECLARE @selected_student_count INT;

SELECT @selected_student_count = COUNT(*)
FROM #SelectedStudents;

SELECT
    occupancy.source_slot_id,
    occupancy.series_id,
    occupancy.series_name,
    occupancy.day_of_week,
    occupancy.slot_index,
    occupancy.para_num,
    occupancy.start_time,
    occupancy.end_time,
    occupancy.start_week,
    occupancy.end_week,
    occupancy.skip_weeks,
    CAST(1 AS BIT) AS is_busy,
    COUNT(DISTINCT occupancy.student_id) AS busy_student_count,
    @selected_student_count AS selected_student_count,
    COUNT(DISTINCT occupancy.series_id) AS conflicting_series_count,
    COUNT(DISTINCT occupancy.root_audience_id) AS conflicting_audience_count
FROM #StudentOccupancy AS occupancy
GROUP BY
    occupancy.source_slot_id,
    occupancy.series_id,
    occupancy.series_name,
    occupancy.day_of_week,
    occupancy.slot_index,
    occupancy.para_num,
    occupancy.start_time,
    occupancy.end_time,
    occupancy.start_week,
    occupancy.end_week,
    occupancy.skip_weeks
ORDER BY
    occupancy.day_of_week,
    occupancy.start_time,
    occupancy.end_time,
    occupancy.source_slot_id;

SELECT DISTINCT
    occupancy.source_slot_id,
    occupancy.day_of_week,
    occupancy.slot_index,
    occupancy.start_time,
    occupancy.end_time,
    occupancy.student_id,
    student.Name AS student_name,
    occupancy.series_id,
    occupancy.series_name,
    occupancy.root_audience_id,
    audience.Name AS conflicting_audience_name
FROM #StudentOccupancy AS occupancy
INNER JOIN dbo.Student AS student
    ON student.id = occupancy.student_id
LEFT JOIN dbo.Audience AS audience
    ON audience.id = occupancy.root_audience_id
WHERE occupancy.student_id IS NOT NULL
ORDER BY
    occupancy.day_of_week,
    occupancy.start_time,
    occupancy.source_slot_id,
    student.Name,
    occupancy.series_name;
