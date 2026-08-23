USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'placement_mode') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot
    ADD placement_mode VARCHAR(10) NULL;
END;
GO

-- Проверка структуры после ручного применения. Legacy-строки остаются NULL.
SELECT
    c.[name] AS column_name,
    TYPE_NAME(c.user_type_id) AS data_type,
    c.max_length,
    c.is_nullable
FROM sys.columns AS c
WHERE c.object_id = OBJECT_ID(N'dbo.SeriesSlot')
  AND c.[name] = N'placement_mode';
GO
