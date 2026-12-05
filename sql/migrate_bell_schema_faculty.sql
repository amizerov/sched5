/*
  Transactional BellSchema -> Facultet migration.
  Run manually in a test database first. The application never executes this file.
  @finalize = 0 leaves unresolved rows nullable for manual assignment.
  @commit = 0 runs all changes and checks inside a transaction, then rolls back.
*/
USE [msu_sched];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.BellSchema', N'facultet_id') IS NULL
    ALTER TABLE dbo.BellSchema ADD facultet_id int NULL;

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.BellSchema') AND name = N'IX_BellSchema_facultet_id')
    CREATE INDEX IX_BellSchema_facultet_id ON dbo.BellSchema(facultet_id);
GO

DECLARE @finalize bit = 0;
DECLARE @commit bit = 0;

CREATE TABLE #MigrationBaseline
(
    metric nvarchar(80) NOT NULL PRIMARY KEY,
    value bigint NULL
);

INSERT INTO #MigrationBaseline(metric, value)
SELECT N'Timetable', COUNT_BIG(*) FROM dbo.Timetable
UNION ALL SELECT N'Series', COUNT_BIG(*) FROM dbo.Series
UNION ALL SELECT N'SeriesSlot', COUNT_BIG(*) FROM dbo.SeriesSlot
UNION ALL SELECT N'Schedule', COUNT_BIG(*) FROM dbo.Schedule
UNION ALL SELECT N'BellSchema', COUNT_BIG(*) FROM dbo.BellSchema
UNION ALL SELECT N'BellSlots', COUNT_BIG(*) FROM dbo.x_BellSchema_ParaNum;

DECLARE @null_series_slots_before bigint = (SELECT COUNT_BIG(*) FROM dbo.SeriesSlot WHERE bellSchema_id IS NULL);
DECLARE @schedule_fingerprint_before int = (
    SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, series_id, paraNum, startDt, endDt, series_slot_id, occurrence_no, is_cancelled))
    FROM dbo.Schedule
);
DECLARE @series_fingerprint_before int = (
    SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, timetable_id, weeks_count, start_date, end_date, week_parity))
    FROM dbo.Series
);
DECLARE @slot_fingerprint_before int = (
    SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, series_id, day_of_week, slot_index, paraNum_id, para_num, start_time, end_time, start_week, end_week, skip_weeks, is_active, academic_hours, placement_mode, time_override))
    FROM dbo.SeriesSlot
);

CREATE TABLE #BellSchemaMap
(
    old_bell_schema_id int NOT NULL,
    facultet_id int NOT NULL,
    new_bell_schema_id int NOT NULL,
    reused_original bit NOT NULL,
    PRIMARY KEY (old_bell_schema_id, facultet_id)
);

CREATE TABLE #BellSlotMap
(
    old_bell_schema_id int NOT NULL,
    old_para_num_id int NOT NULL,
    new_bell_schema_id int NOT NULL,
    new_para_num_id int NOT NULL,
    PRIMARY KEY (old_bell_schema_id, old_para_num_id, new_bell_schema_id)
);

CREATE TABLE #TimetableBellUsage
(
    bell_schema_id int NOT NULL,
    facultet_id int NOT NULL
);

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    INSERT INTO #TimetableBellUsage(bell_schema_id, facultet_id)
    SELECT tbs.bell_schema_id, t.facultet_id
    FROM dbo.TimetableBellSchema AS tbs
    INNER JOIN dbo.Timetable AS t ON t.id = tbs.timetable_id;
END;

INSERT INTO #BellSchemaMap(old_bell_schema_id, facultet_id, new_bell_schema_id, reused_original)
SELECT DISTINCT u.bell_schema_id, u.facultet_id, 0, 0
FROM (
    SELECT s.bellSchema_id AS bell_schema_id, t.facultet_id
    FROM dbo.Series AS s INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
    UNION
    SELECT ss.bellSchema_id, t.facultet_id
    FROM dbo.SeriesSlot AS ss
    INNER JOIN dbo.Series AS s ON s.id = ss.series_id
    INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
    UNION
    SELECT bell_schema_id, facultet_id
    FROM #TimetableBellUsage
) AS u
INNER JOIN dbo.BellSchema AS bs ON bs.id = u.bell_schema_id
INNER JOIN dbo.Facultet AS f ON f.id = u.facultet_id;

IF EXISTS (
    SELECT 1
    FROM dbo.SeriesSlot
    WHERE bellSchema_id IS NULL
)
    PRINT N'В SeriesSlot обнаружены строки с NULL bellSchema_id. Они не изменяются и сохраняются.';

DECLARE @old_id int, @facultet_id int, @new_id int;
DECLARE map_cursor CURSOR LOCAL FAST_FORWARD FOR
SELECT old_bell_schema_id, facultet_id
FROM #BellSchemaMap
ORDER BY old_bell_schema_id, facultet_id;
OPEN map_cursor;
FETCH NEXT FROM map_cursor INTO @old_id, @facultet_id;
WHILE @@FETCH_STATUS = 0
BEGIN
    IF NOT EXISTS (SELECT 1 FROM #BellSchemaMap WHERE old_bell_schema_id = @old_id AND reused_original = 1)
    BEGIN
        UPDATE dbo.BellSchema SET facultet_id = @facultet_id WHERE id = @old_id;
        SET @new_id = @old_id;
        UPDATE #BellSchemaMap
        SET new_bell_schema_id = @new_id, reused_original = 1
        WHERE old_bell_schema_id = @old_id AND facultet_id = @facultet_id;
    END
    ELSE
    BEGIN
        INSERT INTO dbo.BellSchema([Name], [Description], building_id, facultet_id)
        SELECT [Name], [Description], building_id, @facultet_id
        FROM dbo.BellSchema WHERE id = @old_id;
        SET @new_id = CONVERT(int, SCOPE_IDENTITY());
        UPDATE #BellSchemaMap SET new_bell_schema_id = @new_id
        WHERE old_bell_schema_id = @old_id AND facultet_id = @facultet_id;
        INSERT INTO dbo.x_BellSchema_ParaNum(paraNum_id, bellSchema_id, startTime, endTime)
        SELECT paraNum_id, @new_id, startTime, endTime
        FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = @old_id;
    END;
    FETCH NEXT FROM map_cursor INTO @old_id, @facultet_id;
END;
CLOSE map_cursor;
DEALLOCATE map_cursor;

INSERT INTO #BellSlotMap
SELECT old_x.bellSchema_id, old_x.paraNum_id, map.new_bell_schema_id, old_x.paraNum_id
FROM dbo.x_BellSchema_ParaNum AS old_x
INNER JOIN #BellSchemaMap AS map ON map.old_bell_schema_id = old_x.bellSchema_id;

UPDATE s
SET bellSchema_id = map.new_bell_schema_id
FROM dbo.Series AS s
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN #BellSchemaMap AS map ON map.old_bell_schema_id = s.bellSchema_id AND map.facultet_id = t.facultet_id;

UPDATE ss
SET bellSchema_id = map.new_bell_schema_id
FROM dbo.SeriesSlot AS ss
INNER JOIN dbo.Series AS s ON s.id = ss.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN #BellSchemaMap AS map ON map.old_bell_schema_id = ss.bellSchema_id AND map.facultet_id = t.facultet_id;

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    UPDATE tbs
    SET bell_schema_id = map.new_bell_schema_id
    FROM dbo.TimetableBellSchema AS tbs
    INNER JOIN dbo.Timetable AS t ON t.id = tbs.timetable_id
    INNER JOIN #BellSchemaMap AS map ON map.old_bell_schema_id = tbs.bell_schema_id AND map.facultet_id = t.facultet_id;
END;

IF @finalize = 1
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.BellSchema WHERE facultet_id IS NULL)
        THROW 51280, N'Остались схемы звонков без факультета. Назначьте факультет и повторите финализацию.', 1;
    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_BellSchema_Facultet')
        ALTER TABLE dbo.BellSchema WITH CHECK ADD CONSTRAINT FK_BellSchema_Facultet FOREIGN KEY (facultet_id) REFERENCES dbo.Facultet(id);

    IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.BellSchema') AND name = N'IX_BellSchema_facultet_id')
        DROP INDEX IX_BellSchema_facultet_id ON dbo.BellSchema;
    IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.BellSchema') AND name = N'UX_BellSchema_id_facultet')
        DROP INDEX UX_BellSchema_id_facultet ON dbo.BellSchema;

    ALTER TABLE dbo.BellSchema ALTER COLUMN facultet_id int NOT NULL;

    CREATE INDEX IX_BellSchema_facultet_id ON dbo.BellSchema(facultet_id);
    CREATE UNIQUE INDEX UX_BellSchema_id_facultet ON dbo.BellSchema(id, facultet_id);
END;

IF (SELECT COUNT_BIG(*) FROM dbo.Timetable) <> (SELECT value FROM #MigrationBaseline WHERE metric = N'Timetable')
   OR (SELECT COUNT_BIG(*) FROM dbo.Series) <> (SELECT value FROM #MigrationBaseline WHERE metric = N'Series')
   OR (SELECT COUNT_BIG(*) FROM dbo.SeriesSlot) <> (SELECT value FROM #MigrationBaseline WHERE metric = N'SeriesSlot')
   OR (SELECT COUNT_BIG(*) FROM dbo.Schedule) <> (SELECT value FROM #MigrationBaseline WHERE metric = N'Schedule')
    THROW 51281, N'Изменилось количество расписаний, серий, интервалов или занятий.', 1;

IF (SELECT COUNT_BIG(*) FROM dbo.SeriesSlot WHERE bellSchema_id IS NULL) <> @null_series_slots_before
    THROW 51282, N'Изменилось количество SeriesSlot с NULL bellSchema_id.', 1;

IF ISNULL((SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, series_id, paraNum, startDt, endDt, series_slot_id, occurrence_no, is_cancelled)) FROM dbo.Schedule), 0) <> ISNULL(@schedule_fingerprint_before, 0)
    THROW 51283, N'Изменилось фактическое время или состояние занятий Schedule.', 1;

IF ISNULL((SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, timetable_id, weeks_count, start_date, end_date, week_parity)) FROM dbo.Series), 0) <> ISNULL(@series_fingerprint_before, 0)
    THROW 51284, N'Изменились даты, периодичность или параметры серий.', 1;

IF ISNULL((SELECT CHECKSUM_AGG(BINARY_CHECKSUM(id, series_id, day_of_week, slot_index, paraNum_id, para_num, start_time, end_time, start_week, end_week, skip_weeks, is_active, academic_hours, placement_mode, time_override)) FROM dbo.SeriesSlot), 0) <> ISNULL(@slot_fingerprint_before, 0)
    THROW 51285, N'Изменились время или периодичность SeriesSlot.', 1;

IF EXISTS (
    SELECT 1
    FROM dbo.Series AS s
    INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
    INNER JOIN dbo.BellSchema AS bs ON bs.id = s.bellSchema_id
    WHERE bs.facultet_id <> t.facultet_id
)
    THROW 51286, N'Остались межфакультетные ссылки Series на схемы звонков.', 1;

IF EXISTS (
    SELECT 1
    FROM dbo.SeriesSlot AS ss
    INNER JOIN dbo.Series AS s ON s.id = ss.series_id
    INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
    INNER JOIN dbo.BellSchema AS bs ON bs.id = ss.bellSchema_id
    WHERE bs.facultet_id <> t.facultet_id
)
    THROW 51287, N'Остались межфакультетные ссылки SeriesSlot на схемы звонков.', 1;

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
   AND EXISTS (
    SELECT 1
    FROM dbo.TimetableBellSchema AS tbs
    INNER JOIN dbo.Timetable AS t ON t.id = tbs.timetable_id
    INNER JOIN dbo.BellSchema AS bs ON bs.id = tbs.bell_schema_id
    WHERE bs.facultet_id <> t.facultet_id
)
    THROW 51288, N'Остались межфакультетные ссылки TimetableBellSchema на схемы звонков.', 1;

IF (SELECT COUNT_BIG(*) FROM dbo.BellSchema)
   <> (SELECT value FROM #MigrationBaseline WHERE metric = N'BellSchema')
      + (SELECT COUNT_BIG(*) FROM #BellSchemaMap WHERE reused_original = 0)
    THROW 51289, N'Количество схем не соответствует карте копирования.', 1;

IF EXISTS (
    SELECT 1
    FROM #BellSchemaMap AS map
    INNER JOIN dbo.BellSchema AS source_schema ON source_schema.id = map.old_bell_schema_id
    INNER JOIN dbo.BellSchema AS copied_schema ON copied_schema.id = map.new_bell_schema_id
    WHERE map.reused_original = 0
      AND (
          ISNULL(source_schema.[Name], N'') <> ISNULL(copied_schema.[Name], N'')
          OR ISNULL(source_schema.[Description], N'') <> ISNULL(copied_schema.[Description], N'')
          OR ISNULL(source_schema.building_id, -1) <> ISNULL(copied_schema.building_id, -1)
          OR (SELECT COUNT(*) FROM dbo.x_BellSchema_ParaNum AS source_slot WHERE source_slot.bellSchema_id = source_schema.id)
             <> (SELECT COUNT(*) FROM dbo.x_BellSchema_ParaNum AS copied_slot WHERE copied_slot.bellSchema_id = copied_schema.id)
          OR ISNULL((SELECT CHECKSUM_AGG(BINARY_CHECKSUM(paraNum_id, startTime, endTime)) FROM dbo.x_BellSchema_ParaNum AS source_slot WHERE source_slot.bellSchema_id = source_schema.id), 0)
             <> ISNULL((SELECT CHECKSUM_AGG(BINARY_CHECKSUM(paraNum_id, startTime, endTime)) FROM dbo.x_BellSchema_ParaNum AS copied_slot WHERE copied_slot.bellSchema_id = copied_schema.id), 0)
      )
)
    THROW 51290, N'Копия схемы или её интервалы отличаются от исходной записи.', 1;

SELECT
    map.old_bell_schema_id,
    source_schema.[Name] AS old_bell_schema_name,
    map.facultet_id,
    faculty.[Name] AS faculty_name,
    map.new_bell_schema_id,
    target_schema.[Name] AS new_bell_schema_name,
    map.reused_original
FROM #BellSchemaMap AS map
LEFT JOIN dbo.BellSchema AS source_schema ON source_schema.id = map.old_bell_schema_id
LEFT JOIN dbo.Facultet AS faculty ON faculty.id = map.facultet_id
LEFT JOIN dbo.BellSchema AS target_schema ON target_schema.id = map.new_bell_schema_id
ORDER BY map.old_bell_schema_id, map.facultet_id;

SELECT
    slot_map.old_bell_schema_id,
    source_schema.[Name] AS old_bell_schema_name,
    slot_map.old_para_num_id,
    slot_map.new_bell_schema_id,
    target_schema.[Name] AS new_bell_schema_name,
    slot_map.new_para_num_id
FROM #BellSlotMap AS slot_map
LEFT JOIN dbo.BellSchema AS source_schema ON source_schema.id = slot_map.old_bell_schema_id
LEFT JOIN dbo.BellSchema AS target_schema ON target_schema.id = slot_map.new_bell_schema_id
ORDER BY slot_map.old_bell_schema_id, slot_map.old_para_num_id, slot_map.new_bell_schema_id;
SELECT id, [Name] FROM dbo.BellSchema WHERE facultet_id IS NULL ORDER BY id;

SELECT
    (SELECT COUNT_BIG(*) FROM dbo.Timetable) AS timetables_after_checks,
    (SELECT COUNT_BIG(*) FROM dbo.Series) AS series_after_checks,
    (SELECT COUNT_BIG(*) FROM dbo.SeriesSlot) AS series_slots_after_checks,
    (SELECT COUNT_BIG(*) FROM dbo.Schedule) AS schedules_after_checks,
    (SELECT COUNT_BIG(*) FROM dbo.BellSchema) AS bell_schemas_after_checks,
    (SELECT COUNT_BIG(*) FROM dbo.x_BellSchema_ParaNum) AS bell_slots_after_checks;

IF @commit = 1
BEGIN
    COMMIT TRANSACTION;
    PRINT N'Миграция подтверждена и зафиксирована.';
END
ELSE
BEGIN
    ROLLBACK TRANSACTION;
    PRINT N'Проверка завершена. Все изменения отменены через ROLLBACK.';
END;
