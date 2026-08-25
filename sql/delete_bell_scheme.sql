USE [msu_sched];
GO

DECLARE @bell_schema_id INT = 2;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF @bell_schema_id = 1
    THROW 51072, N'Стандартную схему нельзя удалить.', 1;

BEGIN TRANSACTION;

IF NOT EXISTS (SELECT 1 FROM dbo.BellSchema WITH (UPDLOCK, HOLDLOCK) WHERE id = @bell_schema_id)
    THROW 51070, N'Схема звонков не найдена.', 1;

DECLARE @used_by_timetable BIT = 0;

-- The relation is introduced by a separately applied optional migration, so
-- this script must remain executable while that migration is still pending.
IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NOT NULL
BEGIN
    EXEC sys.sp_executesql
        N'IF EXISTS (
              SELECT 1
              FROM dbo.TimetableBellSchema
              WHERE bell_schema_id = @schema_id
          )
          SET @is_used = 1;',
        N'@schema_id INT, @is_used BIT OUTPUT',
        @schema_id = @bell_schema_id,
        @is_used = @used_by_timetable OUTPUT;
END;

IF EXISTS (SELECT 1 FROM dbo.Series WHERE bellSchema_id = @bell_schema_id)
   OR EXISTS (SELECT 1 FROM dbo.SeriesSlot WHERE bellSchema_id = @bell_schema_id)
   OR @used_by_timetable = 1
    THROW 51073, N'Схема используется в расписаниях или сериях занятий и не может быть удалена.', 1;

DELETE FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = @bell_schema_id;
DELETE FROM dbo.BellSchema WHERE id = @bell_schema_id;

COMMIT TRANSACTION;
