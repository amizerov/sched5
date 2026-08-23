/*
  Регулярные клетки, занятые выбранными преподавателями.

  Запрос читает только шаблон регулярных занятий (SeriesSlot).
  Фактические занятия Schedule, отмены и ручные переносы здесь не учитываются.
*/

DECLARE @timetable_id INT = 2204;
DECLARE @prepod_ids_xml NVARCHAR(MAX) = N'<ids><prepod id="123" /></ids>';
DECLARE @exclude_series_id INT = NULL; -- ID редактируемой серии

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @prepod_document XML = CONVERT(XML, @prepod_ids_xml);

DECLARE @PrepodIds TABLE
(
    prepod_id INT NOT NULL PRIMARY KEY
);

INSERT INTO @PrepodIds (prepod_id)
SELECT DISTINCT
    CONVERT(INT, prepod.node.value('(@id)[1]', 'NVARCHAR(20)'))
FROM @prepod_document.nodes('/ids/prepod') AS prepod(node)
WHERE CONVERT(INT, prepod.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

SELECT DISTINCT
    ss.id AS source_slot_id,
    ps.prepod_id,
    ss.day_of_week,
    ss.slot_index,
    ss.para_num,
    ss.start_time,
    ss.end_time,
    ss.start_week,
    ss.end_week,
    ss.skip_weeks,
    s.id   AS series_id,
    s.Name AS series_name
FROM dbo.Series AS s
INNER JOIN dbo.x_Prepod_Series AS ps
    ON ps.series_id = s.id
INNER JOIN @PrepodIds AS selectedPrepod
    ON selectedPrepod.prepod_id = ps.prepod_id
INNER JOIN dbo.SeriesSlot AS ss
    ON ss.series_id = s.id
WHERE s.timetable_id = @timetable_id
  AND ss.is_active = 1
  AND (
        @exclude_series_id IS NULL
        OR s.id <> @exclude_series_id
      )
ORDER BY
    ss.day_of_week,
    ss.start_time,
    ss.id,
    ps.prepod_id,
    s.id;
