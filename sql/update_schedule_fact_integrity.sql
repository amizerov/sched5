/*
  Этап 1. Целостность фактического расписания.

  Идемпотентная миграция:
  - дополняет Schedule атрибутами конкретного занятия;
  - вводит отдельные составы (audiences) конкретного занятия;
  - переносит существующие составы серии в фактические занятия;
  - добавляет индексы для поиска пересечений.

  Выполнять в базе msu_sched перед публикацией приложения.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Schedule', N'comment') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD [comment] NVARCHAR(1000) NULL;
END;

IF COL_LENGTH(N'dbo.Schedule', N'lock_mask') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD lock_mask INT NOT NULL
            CONSTRAINT DF_Schedule_lock_mask DEFAULT (0);
END;

IF COL_LENGTH(N'dbo.Schedule', N'source_scenario_id') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD source_scenario_id INT NULL;
END;

IF COL_LENGTH(N'dbo.Schedule', N'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD updated_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_Schedule_updated_at DEFAULT (SYSUTCDATETIME());
END;

IF COL_LENGTH(N'dbo.Schedule', N'updated_by') IS NULL
BEGIN
    ALTER TABLE dbo.Schedule
        ADD updated_by NVARCHAR(120) NULL;
END;

IF OBJECT_ID(N'dbo.CK_Schedule_lock_mask_nonnegative', N'C') IS NULL
BEGIN
    EXEC sys.sp_executesql N'
        ALTER TABLE dbo.Schedule WITH CHECK
            ADD CONSTRAINT CK_Schedule_lock_mask_nonnegative
                CHECK (lock_mask >= 0);
    ';
END;

IF OBJECT_ID(N'dbo.x_Schedule_Audience', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.x_Schedule_Audience (
        schedule_id INT NOT NULL,
        audience_id INT NOT NULL,
        role_type NVARCHAR(30) NOT NULL
            CONSTRAINT DF_x_Schedule_Audience_role_type DEFAULT (N'participant'),
        is_inherited BIT NOT NULL
            CONSTRAINT DF_x_Schedule_Audience_is_inherited DEFAULT (1),
        created_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_x_Schedule_Audience_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_x_Schedule_Audience_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_x_Schedule_Audience
            PRIMARY KEY CLUSTERED (schedule_id, audience_id),
        CONSTRAINT FK_x_Schedule_Audience_Schedule
            FOREIGN KEY (schedule_id) REFERENCES dbo.Schedule(id) ON DELETE CASCADE,
        CONSTRAINT FK_x_Schedule_Audience_Audience
            FOREIGN KEY (audience_id) REFERENCES dbo.Audience(id)
    );
END;

/*
  Безопасный backfill: добавляем только отсутствующие связи.
  Повторный запуск не перезаписывает уже сделанные индивидуальные назначения.
*/
INSERT INTO dbo.x_Schedule_Audience (
    schedule_id,
    audience_id,
    role_type,
    is_inherited
)
SELECT
    sc.id,
    xsa.audience_id,
    N'participant',
    1
FROM dbo.Schedule AS sc
INNER JOIN dbo.x_Series_Audience AS xsa
    ON xsa.series_id = sc.series_id
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.x_Schedule_Audience AS existing
    WHERE existing.schedule_id = sc.id
      AND existing.audience_id = xsa.audience_id
);

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Schedule')
      AND name = N'IX_Schedule_time'
)
BEGIN
    EXEC sys.sp_executesql N'
        CREATE NONCLUSTERED INDEX IX_Schedule_time
            ON dbo.Schedule (startDt, endDt)
            INCLUDE (series_id, prepod_id, room_id, paraNum, is_manual_override, lock_mask);
    ';
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Schedule')
      AND name = N'IX_Schedule_room_time'
)
BEGIN
    EXEC sys.sp_executesql N'
        CREATE NONCLUSTERED INDEX IX_Schedule_room_time
            ON dbo.Schedule (room_id, startDt, endDt)
            INCLUDE (series_id, paraNum);
    ';
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Schedule_Audience')
      AND name = N'IX_x_Schedule_Audience_audience'
)
BEGIN
    CREATE NONCLUSTERED INDEX IX_x_Schedule_Audience_audience
        ON dbo.x_Schedule_Audience (audience_id, schedule_id)
        INCLUDE (is_inherited, role_type);
END;

IF OBJECT_ID(N'dbo.x_Schedule_Prepod', N'U') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.indexes
       WHERE object_id = OBJECT_ID(N'dbo.x_Schedule_Prepod')
         AND name = N'IX_x_Schedule_Prepod_prepod'
   )
BEGIN
    CREATE NONCLUSTERED INDEX IX_x_Schedule_Prepod_prepod
        ON dbo.x_Schedule_Prepod (prepod_id, schedule_id);
END;

COMMIT TRANSACTION;
