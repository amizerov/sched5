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

IF EXISTS (SELECT 1 FROM dbo.Series WHERE bellSchema_id = @bell_schema_id)
   OR EXISTS (SELECT 1 FROM dbo.SeriesSlot WHERE bellSchema_id = @bell_schema_id)
    THROW 51073, N'Схема используется в сериях занятий и не может быть удалена.', 1;

DELETE FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = @bell_schema_id;
DELETE FROM dbo.BellSchema WHERE id = @bell_schema_id;

COMMIT TRANSACTION;
