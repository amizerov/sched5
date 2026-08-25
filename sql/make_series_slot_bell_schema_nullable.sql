/*
  Manual idempotent migration for free intervals which have no pair classification.
  It does not update or backfill existing SeriesSlot rows.
*/
USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'bellSchema_id') IS NOT NULL
   AND COLUMNPROPERTY(OBJECT_ID(N'dbo.SeriesSlot'), N'bellSchema_id', 'AllowsNull') = 0
BEGIN
    ALTER TABLE dbo.SeriesSlot ALTER COLUMN bellSchema_id INT NULL;
END;
GO

