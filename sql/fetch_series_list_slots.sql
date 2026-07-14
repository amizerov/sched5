DECLARE @desired_series TABLE (series_id INT PRIMARY KEY);

INSERT INTO @desired_series (series_id)
SELECT DISTINCT TRY_CAST([value] AS INT)
FROM OPENJSON(@series_ids_json)
WHERE TRY_CAST([value] AS INT) IS NOT NULL;

SELECT
    ss.series_id,
    ss.day_of_week,
    COALESCE(pn.Number, ss.slot_index + 1) AS pair_number,
    NULLIF(LTRIM(RTRIM(ss.room_name)), N'') AS room_name
FROM msu_sched.dbo.SeriesSlot AS ss
INNER JOIN @desired_series AS ds ON ds.series_id = ss.series_id
LEFT JOIN msu_sched.dbo.ParaNum AS pn ON pn.id = ss.paraNum_id
WHERE ss.is_active = 1

UNION ALL

SELECT DISTINCT
    sc.series_id,
    ((DATEDIFF(DAY, CONVERT(date, '19000101', 112), CAST(sc.startDt AS date)) % 7) + 7) % 7 AS day_of_week,
    sc.paraNum AS pair_number,
    NULLIF(LTRIM(RTRIM(sc.room_name)), N'') AS room_name
FROM msu_sched.dbo.Schedule AS sc
INNER JOIN @desired_series AS ds ON ds.series_id = sc.series_id
WHERE sc.startDt IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM msu_sched.dbo.SeriesSlot AS existing_slot
      WHERE existing_slot.series_id = sc.series_id
        AND existing_slot.is_active = 1
  )
ORDER BY series_id, day_of_week, pair_number, room_name;
