USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'time_override') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot
    ADD time_override BIT NULL;
END;
GO

SELECT
    c.name,
    TYPE_NAME(c.user_type_id) AS data_type,
    c.is_nullable
FROM sys.columns AS c
WHERE c.object_id = OBJECT_ID(N'dbo.SeriesSlot')
  AND c.name = N'time_override';
GO
