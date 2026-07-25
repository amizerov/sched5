USE [msu_sched];
GO

DECLARE @timetable_id int = 1;
DECLARE @entity_type nvarchar(30) = NULL;
DECLARE @entity_id int = NULL;
DECLARE @event_limit int = 100;

-- APP_QUERY_START
SELECT TOP (@event_limit)
  event_row.id,
  event_row.occurred_at,
  event_row.actor_user_id,
  event_row.actor_login,
  event_row.actor_role_code,
  event_row.timetable_id,
  event_row.entity_type,
  event_row.entity_id,
  event_row.operation,
  event_row.reason,
  event_row.before_json,
  event_row.after_json,
  event_row.correlation_id
FROM msu_sched.dbo.ScheduleAuditEvent AS event_row
WHERE event_row.timetable_id = @timetable_id
  AND (@entity_type IS NULL OR event_row.entity_type = @entity_type)
  AND (@entity_id IS NULL OR event_row.entity_id = @entity_id)
ORDER BY event_row.occurred_at DESC, event_row.id DESC;
