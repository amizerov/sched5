import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sql from 'mssql'
import type { AuthorizedActor } from '@/lib/auth/authorization'
import { enrichSeriesAuditTimeOverrides } from '@/lib/series-audit-time-override'

const APP_QUERY_MARKER = '-- APP_QUERY_START'

type SqlExecutor = {
  request(): sql.Request
}

export type ScheduleAuditEntityType = 'Timetable' | 'Series'
export type ScheduleAuditOperation = 'CREATE' | 'UPDATE' | 'DELETE' | 'ARCHIVE' | 'SET_WORKING'

export type ScheduleAuditEvent = {
  id: string
  occurredAt: string
  actorUserId: number
  actorLogin: string
  actorRoleCode: string | null
  timetableId: number | null
  entityType: ScheduleAuditEntityType
  entityId: number | null
  operation: ScheduleAuditOperation
  reason: string
  beforeJson: string | null
  afterJson: string | null
  correlationId: string
}

export type ScheduleAuditCursor = {
  occurredAt: string
  id: string
}

export type ScheduleAuditPage = {
  events: ScheduleAuditEvent[]
  hasMore: boolean
  nextCursor: ScheduleAuditCursor | null
}

const queryCache = new Map<string, string>()

async function loadAppQuery(fileName: string): Promise<string> {
  const load = async () => {
    const source = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) {
      throw new Error(`В sql/${fileName} отсутствует маркер ${APP_QUERY_MARKER}`)
    }
    return source.slice(markerIndex + APP_QUERY_MARKER.length)
  }

  if (process.env.NODE_ENV !== 'production') return load()
  const cached = queryCache.get(fileName)
  if (cached) return cached
  const query = await load()
  queryCache.set(fileName, query)
  return query
}

async function readSnapshot(
  executor: SqlExecutor,
  fileName: 'get_timetable_audit_snapshot.sql' | 'get_series_audit_snapshot.sql',
  entityId: number
): Promise<string | null> {
  const result = await executor
    .request()
    .input('entity_id', sql.Int, entityId)
    .query<{ snapshot_json: string | null }>(await loadAppQuery(fileName))

  const snapshot = result.recordset?.[0]?.snapshot_json
  return snapshot == null || snapshot === '' ? null : String(snapshot)
}

export function getTimetableAuditSnapshot(executor: SqlExecutor, timetableId: number) {
  return readSnapshot(executor, 'get_timetable_audit_snapshot.sql', timetableId)
}

export async function getSeriesAuditSnapshot(executor: SqlExecutor, seriesId: number) {
  const sourceSnapshot = await readSnapshot(executor, 'get_series_audit_snapshot.sql', seriesId)
  if (!sourceSnapshot) return sourceSnapshot

  const capabilityResult = await executor.request().query<{ has_time_override: number }>(`
    SELECT CASE
      WHEN COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'time_override') IS NULL THEN 0
      ELSE 1
    END AS has_time_override
  `)
  const hasTimeOverrideColumn = Number(capabilityResult.recordset?.[0]?.has_time_override) === 1
  const timeOverrideRows = hasTimeOverrideColumn
    ? (await executor
      .request()
      .input('series_id', sql.Int, seriesId)
      .query<{ id: number; time_override: boolean | null }>(`
        SELECT id, time_override
        FROM msu_sched.dbo.SeriesSlot
        WHERE series_id = @series_id
      `)).recordset.map((row) => ({
        id: Number(row.id),
        timeOverride: row.time_override == null ? null : Boolean(row.time_override)
      }))
    : []
  const snapshot = enrichSeriesAuditTimeOverrides(sourceSnapshot, hasTimeOverrideColumn, timeOverrideRows)

  const roomResult = await executor
    .request()
    .input('series_id', sql.Int, seriesId)
    .query<{ room_id: number | null; room_name: string | null }>(`
      IF COL_LENGTH(N'msu_sched.dbo.Series', N'room_id') IS NOT NULL
      BEGIN
        DECLARE @room_sql NVARCHAR(MAX) = N'
          SELECT room_id, '
          + CASE
              WHEN COL_LENGTH(N'msu_sched.dbo.Series', N'room_name') IS NOT NULL THEN N'room_name'
              ELSE N'CAST(NULL AS NVARCHAR(200)) AS room_name'
            END
          + N'
          FROM msu_sched.dbo.Series
          WHERE id = @series_id';

        EXEC sp_executesql
          @room_sql,
          N'@series_id INT',
          @series_id = @series_id;
      END
      ELSE
      BEGIN
        SELECT
          CAST(NULL AS INT) AS room_id,
          CAST(NULL AS NVARCHAR(200)) AS room_name;
      END
    `)
  const room = roomResult.recordset?.[0]

  try {
    const parsed = JSON.parse(snapshot) as Record<string, unknown>
    parsed.room_id = room?.room_id ?? null
    parsed.room_name = room?.room_name ?? null
    return JSON.stringify(parsed)
  } catch {
    return snapshot
  }
}

export async function appendScheduleAuditEvent(
  executor: SqlExecutor,
  input: {
    actor: AuthorizedActor
    timetableId: number | null
    entityType: ScheduleAuditEntityType
    entityId: number | null
    operation: ScheduleAuditOperation
    reason: string
    beforeJson: string | null
    afterJson: string | null
    correlationId?: string
  }
): Promise<{ id: string; occurredAt: string }> {
  if (!input.beforeJson && !input.afterJson) {
    throw new Error('Запись аудита должна содержать снимок before или after.')
  }

  const correlationId = input.correlationId ?? crypto.randomUUID()
  const result = await executor
    .request()
    .input('actor_user_id', sql.Int, input.actor.appUserId)
    .input('actor_login', sql.NVarChar(255), input.actor.login)
    .input('actor_session_subject', sql.NVarChar(255), input.actor.sessionUserId)
    .input('actor_role_code', sql.NVarChar(80), input.actor.roleCode || null)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('entity_type', sql.NVarChar(30), input.entityType)
    .input('entity_id', sql.Int, input.entityId)
    .input('operation', sql.NVarChar(30), input.operation)
    .input('reason', sql.NVarChar(500), input.reason.trim())
    .input('before_json', sql.NVarChar(sql.MAX), input.beforeJson)
    .input('after_json', sql.NVarChar(sql.MAX), input.afterJson)
    .input('correlation_id', sql.UniqueIdentifier, correlationId)
    .query<{ id: string | number; occurred_at: Date }>(await loadAppQuery('insert_schedule_audit_event.sql'))

  const row = result.recordset?.[0]
  if (!row) throw new Error('SQL Server не вернул созданную запись журнала.')
  return {
    id: String(row.id),
    occurredAt: new Date(row.occurred_at).toISOString()
  }
}

export async function listScheduleAuditEvents(
  executor: SqlExecutor,
  input: {
    timetableId: number
    entityType?: ScheduleAuditEntityType | null
    entityId?: number | null
    operation?: 'CREATE' | 'UPDATE' | 'DELETE' | null
    cursor?: ScheduleAuditCursor | null
    limit?: number
  }
): Promise<ScheduleAuditPage> {
  const limit = Math.min(50, Math.max(1, Math.trunc(input.limit ?? 30)))
  const result = await executor
    .request()
    .input('timetable_id', sql.Int, input.timetableId)
    .input('entity_type', sql.NVarChar(30), input.entityType ?? null)
    .input('entity_id', sql.Int, input.entityId ?? null)
    .input('operation_filter', sql.NVarChar(30), input.operation ?? null)
    .input(
      'cursor_occurred_at',
      sql.DateTime2(3),
      input.cursor?.occurredAt ? new Date(input.cursor.occurredAt) : null
    )
    .input('cursor_id', sql.BigInt, input.cursor?.id ?? null)
    .input('event_limit', sql.Int, limit + 1)
    .query(await loadAppQuery('list_schedule_audit_events.sql'))

  const mapped = (result.recordset ?? []).map((row: any) => ({
    id: String(row.id),
    occurredAt: new Date(row.occurred_at).toISOString(),
    actorUserId: Number(row.actor_user_id),
    actorLogin: String(row.actor_login),
    actorRoleCode: row.actor_role_code == null ? null : String(row.actor_role_code),
    timetableId: row.timetable_id == null ? null : Number(row.timetable_id),
    entityType: String(row.entity_type) as ScheduleAuditEntityType,
    entityId: row.entity_id == null ? null : Number(row.entity_id),
    operation: String(row.operation) as ScheduleAuditOperation,
    reason: String(row.reason),
    beforeJson: row.before_json == null ? null : String(row.before_json),
    afterJson: row.after_json == null ? null : String(row.after_json),
    correlationId: String(row.correlation_id)
  }))
  const hasMore = mapped.length > limit
  const events = hasMore ? mapped.slice(0, limit) : mapped
  const last = events.at(-1)
  return {
    events,
    hasMore,
    nextCursor: hasMore && last
      ? { occurredAt: last.occurredAt, id: last.id }
      : null
  }
}
