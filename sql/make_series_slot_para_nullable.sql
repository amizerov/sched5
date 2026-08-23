USE msu_sched;
GO

SELECT
    OBJECT_NAME(c.object_id) AS table_name,
    c.[name] AS column_name,
    c.is_nullable
FROM sys.columns AS c
WHERE (c.object_id = OBJECT_ID(N'dbo.SeriesSlot') AND c.[name] IN (N'paraNum_id', N'para_num'))
   OR (c.object_id = OBJECT_ID(N'dbo.Schedule') AND c.[name] = N'paraNum')
ORDER BY table_name, column_name;
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'paraNum_id') IS NOT NULL
   AND COLUMNPROPERTY(OBJECT_ID(N'dbo.SeriesSlot'), N'paraNum_id', 'AllowsNull') = 0
BEGIN
    ALTER TABLE dbo.SeriesSlot ALTER COLUMN paraNum_id INT NULL;
END;
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'para_num') IS NOT NULL
   AND COLUMNPROPERTY(OBJECT_ID(N'dbo.SeriesSlot'), N'para_num', 'AllowsNull') = 0
BEGIN
    ALTER TABLE dbo.SeriesSlot ALTER COLUMN para_num INT NULL;
END;
GO

IF OBJECT_ID(N'dbo.Schedule', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.Schedule', N'paraNum') IS NOT NULL
   AND COLUMNPROPERTY(OBJECT_ID(N'dbo.Schedule'), N'paraNum', 'AllowsNull') = 0
BEGIN
    DECLARE @had_schedule_time_index bit = CASE WHEN EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE object_id = OBJECT_ID(N'dbo.Schedule') AND [name] = N'IX_Schedule_time'
    ) THEN 1 ELSE 0 END;
    DECLARE @had_schedule_room_time_index bit = CASE WHEN EXISTS (
        SELECT 1 FROM sys.indexes
        WHERE object_id = OBJECT_ID(N'dbo.Schedule') AND [name] = N'IX_Schedule_room_time'
    ) THEN 1 ELSE 0 END;

    IF @had_schedule_time_index = 1
        DROP INDEX IX_Schedule_time ON dbo.Schedule;

    IF @had_schedule_room_time_index = 1
        DROP INDEX IX_Schedule_room_time ON dbo.Schedule;

    ALTER TABLE dbo.Schedule ALTER COLUMN paraNum INT NULL;

    IF @had_schedule_time_index = 1
    BEGIN
        CREATE NONCLUSTERED INDEX IX_Schedule_time
            ON dbo.Schedule (startDt, endDt)
            INCLUDE (series_id, prepod_id, room_id, paraNum, is_manual_override, lock_mask);
    END;

    IF @had_schedule_room_time_index = 1
    BEGIN
        CREATE NONCLUSTERED INDEX IX_Schedule_room_time
            ON dbo.Schedule (room_id, startDt, endDt)
            INCLUDE (series_id, paraNum);
    END;
END;
GO

SELECT
    OBJECT_NAME(c.object_id) AS table_name,
    c.[name] AS column_name,
    c.is_nullable
FROM sys.columns AS c
WHERE (c.object_id = OBJECT_ID(N'dbo.SeriesSlot') AND c.[name] IN (N'paraNum_id', N'para_num'))
   OR (c.object_id = OBJECT_ID(N'dbo.Schedule') AND c.[name] = N'paraNum')
ORDER BY table_name, column_name;
