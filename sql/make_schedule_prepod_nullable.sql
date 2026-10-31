USE msu_sched;
GO

/*
  A lesson may be created before a teacher is assigned. Series.prepod_id
  already permits NULL; Schedule must use the same representation.
  This migration changes only the nullability and leaves existing
  assignments and foreign keys intact.
*/
IF OBJECT_ID(N'dbo.Schedule', N'U') IS NULL
BEGIN
    RAISERROR(N'Table dbo.Schedule was not found.', 16, 1);
    RETURN;
END;
GO

IF COL_LENGTH(N'dbo.Schedule', N'prepod_id') IS NULL
BEGIN
    RAISERROR(N'Column dbo.Schedule.prepod_id was not found.', 16, 1);
    RETURN;
END;
GO

IF COLUMNPROPERTY(OBJECT_ID(N'dbo.Schedule'), N'prepod_id', 'AllowsNull') = 0
BEGIN
    ALTER TABLE dbo.Schedule ALTER COLUMN prepod_id INT NULL;
END;
GO

SELECT
    c.is_nullable
FROM sys.columns AS c
WHERE c.object_id = OBJECT_ID(N'dbo.Schedule')
  AND c.[name] = N'prepod_id';
GO
