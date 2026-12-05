/* Read-only integrity checks after migrate_bell_schema_faculty.sql. */
USE [msu_sched];
GO
SET NOCOUNT ON;

SELECT COUNT(*) AS schemes_without_faculty
FROM dbo.BellSchema WHERE facultet_id IS NULL;

SELECT COUNT(*) AS series_slots_without_bell_schema
FROM dbo.SeriesSlot
WHERE bellSchema_id IS NULL;

SELECT COUNT(*) AS cross_faculty_series_links
FROM dbo.Series AS s
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN dbo.BellSchema AS bs ON bs.id = s.bellSchema_id
WHERE bs.facultet_id <> t.facultet_id;

SELECT COUNT(*) AS cross_faculty_slot_links
FROM dbo.SeriesSlot AS ss
INNER JOIN dbo.Series AS s ON s.id = ss.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN dbo.BellSchema AS bs ON bs.id = ss.bellSchema_id
WHERE bs.facultet_id <> t.facultet_id;

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    SELECT COUNT(*) AS cross_faculty_timetable_links
    FROM dbo.TimetableBellSchema AS tbs
    INNER JOIN dbo.Timetable AS t ON t.id = tbs.timetable_id
    INNER JOIN dbo.BellSchema AS bs ON bs.id = tbs.bell_schema_id
    WHERE bs.facultet_id <> t.facultet_id;
END
ELSE
BEGIN
    SELECT CAST(0 AS int) AS cross_faculty_timetable_links;
END;

SELECT
    (SELECT COUNT(*) FROM dbo.Timetable) AS timetables,
    (SELECT COUNT(*) FROM dbo.Series) AS series,
    (SELECT COUNT(*) FROM dbo.SeriesSlot) AS series_slots,
    (SELECT COUNT(*) FROM dbo.Schedule) AS schedules,
    (SELECT COUNT(*) FROM dbo.x_BellSchema_ParaNum) AS bell_slots;

SELECT
    bs.id AS bell_schema_id,
    bs.[Name] AS bell_schema_name,
    bs.facultet_id,
    f.[Name] AS faculty_name,
    COUNT(x.paraNum_id) AS bell_slot_count
FROM dbo.BellSchema AS bs
LEFT JOIN dbo.Facultet AS f ON f.id = bs.facultet_id
LEFT JOIN dbo.x_BellSchema_ParaNum AS x ON x.bellSchema_id = bs.id
GROUP BY bs.id, bs.[Name], bs.facultet_id, f.[Name]
ORDER BY bs.id;
