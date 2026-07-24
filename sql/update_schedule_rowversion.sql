USE [msu_sched];
GO

/*
  Пункт 1 защиты совместного редактирования.

  Добавляет единообразный SQL Server ROWVERSION в основные изменяемые сущности:
    - dbo.Timetable;
    - dbo.Series;
    - dbo.Schedule.

  Скрипт идемпотентен: повторный запуск не меняет уже созданные столбцы.
  ROWVERSION формируется SQL Server автоматически. Его нельзя задавать вручную,
  использовать как дату/время или переносить между строками.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @expected_column sysname = N'row_version';
DECLARE @rowversion_type_id int = 189;

IF OBJECT_ID(N'dbo.Timetable', N'U') IS NULL
    THROW 51000, N'Не найдена таблица dbo.Timetable.', 1;

IF OBJECT_ID(N'dbo.Series', N'U') IS NULL
    THROW 51000, N'Не найдена таблица dbo.Series.', 1;

IF OBJECT_ID(N'dbo.Schedule', N'U') IS NULL
    THROW 51000, N'Не найдена таблица dbo.Schedule.', 1;

BEGIN TRY
    BEGIN TRANSACTION;

    IF COL_LENGTH(N'dbo.Timetable', @expected_column) IS NULL
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM sys.columns AS column_info
            WHERE column_info.object_id = OBJECT_ID(N'dbo.Timetable')
              AND column_info.system_type_id = @rowversion_type_id
        )
            THROW 51001, N'dbo.Timetable уже содержит ROWVERSION с другим именем. Автоматическое переименование не выполнялось.', 1;

        ALTER TABLE dbo.Timetable
            ADD row_version ROWVERSION;
    END
    ELSE IF NOT EXISTS (
        SELECT 1
        FROM sys.columns AS column_info
        WHERE column_info.object_id = OBJECT_ID(N'dbo.Timetable')
          AND column_info.name = @expected_column
          AND column_info.system_type_id = @rowversion_type_id
    )
        THROW 51002, N'dbo.Timetable.row_version существует, но имеет тип, отличный от ROWVERSION.', 1;

    IF COL_LENGTH(N'dbo.Series', @expected_column) IS NULL
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM sys.columns AS column_info
            WHERE column_info.object_id = OBJECT_ID(N'dbo.Series')
              AND column_info.system_type_id = @rowversion_type_id
        )
            THROW 51003, N'dbo.Series уже содержит ROWVERSION с другим именем. Автоматическое переименование не выполнялось.', 1;

        ALTER TABLE dbo.Series
            ADD row_version ROWVERSION;
    END
    ELSE IF NOT EXISTS (
        SELECT 1
        FROM sys.columns AS column_info
        WHERE column_info.object_id = OBJECT_ID(N'dbo.Series')
          AND column_info.name = @expected_column
          AND column_info.system_type_id = @rowversion_type_id
    )
        THROW 51004, N'dbo.Series.row_version существует, но имеет тип, отличный от ROWVERSION.', 1;

    IF COL_LENGTH(N'dbo.Schedule', @expected_column) IS NULL
    BEGIN
        IF EXISTS (
            SELECT 1
            FROM sys.columns AS column_info
            WHERE column_info.object_id = OBJECT_ID(N'dbo.Schedule')
              AND column_info.system_type_id = @rowversion_type_id
        )
            THROW 51005, N'dbo.Schedule уже содержит ROWVERSION с другим именем. Автоматическое переименование не выполнялось.', 1;

        ALTER TABLE dbo.Schedule
            ADD row_version ROWVERSION;
    END
    ELSE IF NOT EXISTS (
        SELECT 1
        FROM sys.columns AS column_info
        WHERE column_info.object_id = OBJECT_ID(N'dbo.Schedule')
          AND column_info.name = @expected_column
          AND column_info.system_type_id = @rowversion_type_id
    )
        THROW 51006, N'dbo.Schedule.row_version существует, но имеет тип, отличный от ROWVERSION.', 1;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;

    THROW;
END CATCH;

SELECT
    schema_info.name AS schema_name,
    table_info.name AS table_name,
    column_info.name AS column_name,
    CASE
        WHEN column_info.system_type_id = @rowversion_type_id THEN N'rowversion'
        ELSE type_info.name
    END AS data_type,
    column_info.max_length,
    column_info.is_nullable
FROM sys.tables AS table_info
INNER JOIN sys.schemas AS schema_info
    ON schema_info.schema_id = table_info.schema_id
INNER JOIN sys.columns AS column_info
    ON column_info.object_id = table_info.object_id
INNER JOIN sys.types AS type_info
    ON type_info.system_type_id = column_info.system_type_id
   AND type_info.user_type_id = type_info.system_type_id
WHERE schema_info.name = N'dbo'
  AND table_info.name IN (N'Timetable', N'Series', N'Schedule')
  AND column_info.name = @expected_column
ORDER BY
    CASE table_info.name
        WHEN N'Timetable' THEN 1
        WHEN N'Series' THEN 2
        WHEN N'Schedule' THEN 3
        ELSE 4
    END;
GO
