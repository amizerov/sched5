USE [msu_sched];
GO

DECLARE @actor_user_id int = 1;
DECLARE @actor_login nvarchar(255) = N'admin';
DECLARE @actor_session_subject nvarchar(255) = N'admin';
DECLARE @actor_role_code nvarchar(80) = N'system_admin';
DECLARE @timetable_id int = NULL;
DECLARE @entity_type nvarchar(30) = N'Timetable';
DECLARE @entity_id int = 1;
DECLARE @operation nvarchar(30) = N'UPDATE';
DECLARE @reason nvarchar(500) = N'Диагностическая запись';
DECLARE @before_json nvarchar(max) = N'{"id":1,"state":"before"}';
DECLARE @after_json nvarchar(max) = N'{"id":1,"state":"after"}';
DECLARE @correlation_id uniqueidentifier = NEWID();

-- APP_QUERY_START
INSERT INTO msu_sched.dbo.ScheduleAuditEvent
(
  actor_user_id,
  actor_login,
  actor_session_subject,
  actor_role_code,
  timetable_id,
  entity_type,
  entity_id,
  operation,
  reason,
  before_json,
  after_json,
  correlation_id
)
OUTPUT
  INSERTED.id,
  INSERTED.occurred_at
VALUES
(
  @actor_user_id,
  @actor_login,
  @actor_session_subject,
  @actor_role_code,
  @timetable_id,
  @entity_type,
  @entity_id,
  @operation,
  @reason,
  @before_json,
  @after_json,
  @correlation_id
);
