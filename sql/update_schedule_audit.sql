USE [msu_sched];
GO

/*
  Append-only журнал изменений фактического расписания.

  Снимки before/after хранятся как JSON. Журнал намеренно не имеет внешнего
  ключа на AppUser: удаление или деактивация учётной записи не должно удалять
  либо делать недоступной историю уже выполненных действий.

  Скрипт идемпотентен. Повторный запуск не изменяет существующие записи.
*/

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.ScheduleAuditEvent', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.ScheduleAuditEvent
  (
    id                    bigint IDENTITY(1, 1) NOT NULL
      CONSTRAINT PK_ScheduleAuditEvent PRIMARY KEY,
    occurred_at           datetime2(3) NOT NULL
      CONSTRAINT DF_ScheduleAuditEvent_occurred_at DEFAULT SYSUTCDATETIME(),
    actor_user_id         int NOT NULL,
    actor_login           nvarchar(255) NOT NULL,
    actor_session_subject nvarchar(255) NOT NULL,
    actor_role_code       nvarchar(80) NULL,
    timetable_id          int NULL,
    entity_type           nvarchar(30) NOT NULL,
    entity_id             int NULL,
    operation             nvarchar(30) NOT NULL,
    reason                nvarchar(500) NOT NULL,
    before_json           nvarchar(max) NULL,
    after_json            nvarchar(max) NULL,
    correlation_id        uniqueidentifier NOT NULL
      CONSTRAINT DF_ScheduleAuditEvent_correlation_id DEFAULT NEWID(),
    CONSTRAINT CK_ScheduleAuditEvent_entity_type
      CHECK (entity_type IN (N'Timetable', N'Series')),
    CONSTRAINT CK_ScheduleAuditEvent_operation
      CHECK (operation IN (N'CREATE', N'UPDATE', N'DELETE', N'ARCHIVE', N'SET_WORKING')),
    CONSTRAINT CK_ScheduleAuditEvent_snapshot
      CHECK (before_json IS NOT NULL OR after_json IS NOT NULL),
    CONSTRAINT CK_ScheduleAuditEvent_before_json
      CHECK (before_json IS NULL OR ISJSON(before_json) = 1),
    CONSTRAINT CK_ScheduleAuditEvent_after_json
      CHECK (after_json IS NULL OR ISJSON(after_json) = 1)
  );
END;
GO

IF NOT EXISTS
(
  SELECT 1
  FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.ScheduleAuditEvent')
    AND name = N'IX_ScheduleAuditEvent_timetable_time'
)
BEGIN
  CREATE INDEX IX_ScheduleAuditEvent_timetable_time
    ON dbo.ScheduleAuditEvent(timetable_id, occurred_at DESC, id DESC);
END;
GO

IF NOT EXISTS
(
  SELECT 1
  FROM sys.indexes
  WHERE object_id = OBJECT_ID(N'dbo.ScheduleAuditEvent')
    AND name = N'IX_ScheduleAuditEvent_entity_time'
)
BEGIN
  CREATE INDEX IX_ScheduleAuditEvent_entity_time
    ON dbo.ScheduleAuditEvent(entity_type, entity_id, occurred_at DESC, id DESC);
END;
GO

CREATE OR ALTER TRIGGER dbo.TR_ScheduleAuditEvent_AppendOnly
ON dbo.ScheduleAuditEvent
INSTEAD OF UPDATE, DELETE
AS
BEGIN
  SET NOCOUNT ON;
  ;THROW 51220, N'Журнал ScheduleAuditEvent является append-only: изменение и удаление записей запрещено.', 1;
END;
GO

SELECT
  OBJECT_SCHEMA_NAME(object_id) AS schema_name,
  OBJECT_NAME(object_id) AS table_name,
  name AS trigger_name,
  is_disabled
FROM sys.triggers
WHERE parent_id = OBJECT_ID(N'dbo.ScheduleAuditEvent');
GO
