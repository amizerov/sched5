/*
  Read-only audit for BellSchema -> Facultet migration.
  Execute in msu_sched. This script never changes data.
*/
USE [msu_sched];
GO

SELECT
    (SELECT COUNT(*) FROM dbo.Timetable) AS timetables,
    (SELECT COUNT(*) FROM dbo.Series) AS series,
    (SELECT COUNT(*) FROM dbo.SeriesSlot) AS series_slots,
    (SELECT COUNT(*) FROM dbo.Schedule) AS schedules,
    (SELECT COUNT(*) FROM dbo.x_BellSchema_ParaNum) AS bell_slots;

SELECT
    c.TABLE_SCHEMA,
    c.TABLE_NAME,
    c.COLUMN_NAME,
    c.DATA_TYPE,
    c.IS_NULLABLE
FROM INFORMATION_SCHEMA.COLUMNS AS c
WHERE c.COLUMN_NAME LIKE N'%bell%schema%'
   OR c.COLUMN_NAME LIKE N'%schema%bell%'
ORDER BY c.TABLE_SCHEMA, c.TABLE_NAME, c.ORDINAL_POSITION;

SELECT
    OBJECT_SCHEMA_NAME(fkc.parent_object_id) AS parent_schema,
    OBJECT_NAME(fkc.parent_object_id) AS parent_table,
    COL_NAME(fkc.parent_object_id, fkc.parent_column_id) AS parent_column,
    OBJECT_SCHEMA_NAME(fkc.referenced_object_id) AS referenced_schema,
    OBJECT_NAME(fkc.referenced_object_id) AS referenced_table,
    COL_NAME(fkc.referenced_object_id, fkc.referenced_column_id) AS referenced_column,
    fk.name AS foreign_key_name
FROM sys.foreign_key_columns AS fkc
INNER JOIN sys.foreign_keys AS fk ON fk.object_id = fkc.constraint_object_id
WHERE fkc.referenced_object_id = OBJECT_ID(N'dbo.BellSchema')
   OR fkc.parent_object_id = OBJECT_ID(N'dbo.BellSchema')
ORDER BY parent_table, parent_column;

CREATE TABLE #BellSchemaUsage
(
    bell_schema_id int NOT NULL,
    facultet_id int NOT NULL
);

INSERT INTO #BellSchemaUsage(bell_schema_id, facultet_id)
SELECT s.bellSchema_id, t.facultet_id
FROM dbo.Series AS s
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
WHERE s.bellSchema_id IS NOT NULL
UNION
SELECT ss.bellSchema_id, t.facultet_id
FROM dbo.SeriesSlot AS ss
INNER JOIN dbo.Series AS s ON s.id = ss.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
WHERE ss.bellSchema_id IS NOT NULL

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    INSERT INTO #BellSchemaUsage(bell_schema_id, facultet_id)
    SELECT tbs.bell_schema_id, t.facultet_id
    FROM dbo.TimetableBellSchema AS tbs
    INNER JOIN dbo.Timetable AS t ON t.id = tbs.timetable_id
    WHERE tbs.bell_schema_id IS NOT NULL;
END;

SELECT
    u.bell_schema_id,
    bs.[Name] AS bell_schema_name,
    u.facultet_id,
    f.[Name] AS faculty_name,
    COUNT(*) AS reference_count
FROM #BellSchemaUsage AS u
INNER JOIN dbo.BellSchema AS bs ON bs.id = u.bell_schema_id
LEFT JOIN dbo.Facultet AS f ON f.id = u.facultet_id
GROUP BY u.bell_schema_id, bs.[Name], u.facultet_id, f.[Name]
ORDER BY u.bell_schema_id, faculty_name;

SELECT
    bs.id AS bell_schema_id,
    bs.[Name] AS bell_schema_name,
    (SELECT COUNT(*) FROM dbo.Series AS s WHERE s.bellSchema_id = bs.id) AS series_count,
    (SELECT COUNT(*) FROM dbo.SeriesSlot AS ss WHERE ss.bellSchema_id = bs.id) AS series_slot_count,
    (SELECT COUNT(*) FROM #BellSchemaUsage AS u WHERE u.bell_schema_id = bs.id) AS reference_count,
    (SELECT COUNT(DISTINCT u.facultet_id) FROM #BellSchemaUsage AS u WHERE u.bell_schema_id = bs.id) AS used_faculty_count
FROM dbo.BellSchema AS bs
ORDER BY bs.id;

IF COL_LENGTH(N'dbo.BellSchema', N'facultet_id') IS NULL
BEGIN
    SELECT CAST(NULL AS int) AS bell_schema_id, CAST(N'Столбец facultet_id ещё не добавлен' AS nvarchar(255)) AS diagnostic;
END
ELSE
BEGIN
    EXEC(N'SELECT id AS bell_schema_id, [Name] AS bell_schema_name, facultet_id FROM dbo.BellSchema ORDER BY id;');
END;

SELECT
    usage_rows.bell_schema_id,
    usage_rows.facultet_id,
    COUNT(*) AS reference_count
FROM #BellSchemaUsage AS usage_rows
GROUP BY usage_rows.bell_schema_id, usage_rows.facultet_id
ORDER BY usage_rows.bell_schema_id, usage_rows.facultet_id;

SELECT bs.id, bs.[Name]
FROM dbo.BellSchema AS bs
WHERE NOT EXISTS (
       SELECT 1 FROM dbo.Series AS s WHERE s.bellSchema_id = bs.id AND s.timetable_id IS NOT NULL
   ) AND NOT EXISTS (
       SELECT 1 FROM dbo.SeriesSlot AS ss WHERE ss.bellSchema_id = bs.id
   ) AND NOT EXISTS (
       SELECT 1 FROM #BellSchemaUsage AS u WHERE u.bell_schema_id = bs.id
   )
ORDER BY bs.id;

IF COL_LENGTH(N'dbo.BellSchema', N'facultet_id') IS NOT NULL
BEGIN
    EXEC(N'SELECT id, [Name], facultet_id FROM dbo.BellSchema WHERE facultet_id IS NULL ORDER BY id;');
END;
