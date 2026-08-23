/*
  Регулярные клетки, занятые выбранной аудиторией.

  Запрос читает только шаблон регулярных занятий (SeriesSlot).
  Фактические занятия Schedule, отмены и ручные переносы здесь не учитываются.
*/

DECLARE @timetable_id INT = 2204;       -- текущее расписание
DECLARE @room_id INT = 359;             -- выбранная аудитория
DECLARE @exclude_series_id INT = NULL;  -- редактируемая серия или NULL

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

SELECT DISTINCT
    ss.id AS source_slot_id,
    ss.day_of_week,
    ss.slot_index,
    ss.para_num,
    ss.start_time,
    ss.end_time,
    ss.start_week,
    ss.end_week,
    ss.skip_weeks,
    s.id AS series_id,
    s.Name AS series_name,
    r.id AS room_id,
    r.Name AS room_name,
    r.Number AS room_number
FROM dbo.Series AS s
INNER JOIN dbo.SeriesSlot AS ss
    ON ss.series_id = s.id
LEFT JOIN dbo.Room AS r
    ON r.id = ss.room_id
WHERE s.timetable_id = @timetable_id
  AND ss.room_id = @room_id
  AND ss.is_active = 1
  AND (
        @exclude_series_id IS NULL
        OR s.id <> @exclude_series_id
      )
ORDER BY
    ss.day_of_week,
    ss.start_time,
    ss.id;
