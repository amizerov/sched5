USE [msu_sched];
GO

/*
  Чтение фактических занятий одной карточки перед предварительной проверкой
  drag-and-drop. Запрос ничего не изменяет.

  Значения ниже предназначены для самостоятельного запуска в SSMS.
  refs_xml содержит идентификаторы всех Schedule, объединённых в карточку серии.
*/
DECLARE @series_id int = 1186;
DECLARE @series_slot_id int = 1;
DECLARE @timetable_id int = 2204;
DECLARE @faculty_id int = 5; -- Facultet.NFirm
DECLARE @refs_xml nvarchar(max) =
  N'<items><item id="8674" rowVersion="000000000000001D" />'
  + N'<item id="8675" rowVersion="000000000000001E" /></items>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

DECLARE @Expected TABLE
(
  schedule_id int NOT NULL PRIMARY KEY,
  expected_row_version binary(8) NOT NULL
);

DECLARE @document xml = CONVERT(xml, @refs_xml);

INSERT INTO @Expected (schedule_id, expected_row_version)
SELECT
  CONVERT(int, item.node.value('(@id)[1]', 'nvarchar(20)')),
  CONVERT(binary(8), item.node.value('(@rowVersion)[1]', 'nvarchar(16)'), 2)
FROM @document.nodes('/items/item') AS item(node);

SELECT
  schedule.id,
  schedule.row_version,
  schedule.series_id,
  schedule.series_slot_id,
  schedule.occurrence_no,
  schedule.is_manual_override,
  schedule.is_cancelled,
  series.timetable_id,
  schedule.classType_id,
  schedule.prepod_id,
  schedule.room_id,
  COALESCE(
    NULLIF(LTRIM(RTRIM(schedule.room_name)), N''),
    NULLIF(LTRIM(RTRIM(room.[Number])), N'')
  ) AS room_name,
  schedule.paraNum,
  schedule.startDt,
  schedule.endDt,
  schedule.lock_mask,
  schedule.manual_override_mask,
  (
    SELECT COUNT(*)
    FROM dbo.Schedule AS linked_schedule
    WHERE linked_schedule.series_id = @series_id
      AND linked_schedule.series_slot_id = @series_slot_id
      AND ISNULL(linked_schedule.is_manual_override, 0) = 0
      AND ISNULL(linked_schedule.is_cancelled, 0) = 0
  ) AS linked_regular_count
FROM @Expected AS expected
INNER JOIN dbo.Schedule AS schedule
 ON schedule.id = expected.schedule_id
 AND schedule.row_version = expected.expected_row_version
 AND schedule.series_slot_id = @series_slot_id
 AND ISNULL(schedule.is_manual_override, 0) = 0
 AND ISNULL(schedule.is_cancelled, 0) = 0
INNER JOIN dbo.Series AS series
  ON series.id = schedule.series_id
 AND series.id = @series_id
 AND series.timetable_id = @timetable_id
INNER JOIN dbo.Timetable AS timetable
  ON timetable.id = series.timetable_id
 AND timetable.is_working = 1
INNER JOIN dbo.Facultet AS faculty
  ON faculty.id = timetable.facultet_id
 AND faculty.NFirm = @faculty_id
LEFT JOIN dbo.Room AS room
  ON room.id = schedule.room_id
ORDER BY schedule.startDt, schedule.id;

SELECT
  schedule.id AS schedule_id,
  COALESCE(link.prepod_id, schedule.prepod_id) AS prepod_id
FROM dbo.Schedule AS schedule
INNER JOIN @Expected AS expected
  ON expected.schedule_id = schedule.id
LEFT JOIN dbo.x_Schedule_Prepod AS link
  ON link.schedule_id = schedule.id
WHERE schedule.series_id = @series_id
  AND COALESCE(link.prepod_id, schedule.prepod_id) IS NOT NULL;

SELECT
  link.schedule_id,
  link.audience_id
FROM dbo.x_Schedule_Audience AS link
INNER JOIN @Expected AS expected
  ON expected.schedule_id = link.schedule_id;
