import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sql from 'mssql'
import type { ScheduleAuditEvent } from './schedule-audit'

const APP_QUERY_MARKER = '-- APP_QUERY_START'

type NameKind = 'prepod' | 'audience' | 'subject' | 'class_type' | 'room'
type Snapshot = Record<string, unknown>

export type AuditDisplayNames = Record<NameKind, Map<number, string>>

type CollectedIds = Record<NameKind, Set<number>>

const nameBindings = [
  { idKey: 'prepod_id', nameKey: 'prepod_name', kind: 'prepod' },
  { idKey: 'audience_id', nameKey: 'audience_name', kind: 'audience' },
  { idKey: 'subject_id', nameKey: 'subject_name', kind: 'subject' },
  { idKey: 'classType_id', nameKey: 'class_type_name', kind: 'class_type' },
  { idKey: 'room_id', nameKey: 'room_name', kind: 'room' }
] as const

let productionQuery: string | null = null

function emptyIds(): CollectedIds {
  return {
    prepod: new Set(),
    audience: new Set(),
    subject: new Set(),
    class_type: new Set(),
    room: new Set()
  }
}

export function emptyAuditDisplayNames(): AuditDisplayNames {
  return {
    prepod: new Map(),
    audience: new Map(),
    subject: new Map(),
    class_type: new Map(),
    room: new Map()
  }
}

function isRecord(value: unknown): value is Snapshot {
  return value != null && typeof value === 'object' && !Array.isArray(value)
}

function parseJson(value: string | null): unknown {
  if (!value) return null
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

function collectValue(value: unknown, collected: CollectedIds): void {
  if (Array.isArray(value)) {
    for (const item of value) collectValue(item, collected)
    return
  }
  if (!isRecord(value)) return

  for (const binding of nameBindings) {
    const id = Number(value[binding.idKey])
    if (Number.isInteger(id) && id > 0) collected[binding.kind].add(id)
  }
  for (const nested of Object.values(value)) collectValue(nested, collected)
}

export function collectAuditDisplayIds(events: ScheduleAuditEvent[]): CollectedIds {
  const collected = emptyIds()
  for (const event of events) {
    collectValue(parseJson(event.beforeJson), collected)
    collectValue(parseJson(event.afterJson), collected)
  }
  return collected
}

function enrichValue(value: unknown, names: AuditDisplayNames): unknown {
  if (Array.isArray(value)) return value.map((item) => enrichValue(item, names))
  if (!isRecord(value)) return value

  const enriched: Snapshot = Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [key, enrichValue(nested, names)])
  )
  for (const binding of nameBindings) {
    const id = Number(enriched[binding.idKey])
    const current = enriched[binding.nameKey]
    if (!Number.isInteger(id) || id <= 0 || (current != null && String(current).trim())) continue
    const displayName = names[binding.kind].get(id)
    if (displayName) enriched[binding.nameKey] = displayName
  }
  return enriched
}

function enrichJson(value: string | null, names: AuditDisplayNames): string | null {
  const parsed = parseJson(value)
  if (parsed == null) return value
  return JSON.stringify(enrichValue(parsed, names))
}

export function enrichAuditEventDisplayNames(
  event: ScheduleAuditEvent,
  names: AuditDisplayNames
): ScheduleAuditEvent {
  return {
    ...event,
    beforeJson: enrichJson(event.beforeJson, names),
    afterJson: enrichJson(event.afterJson, names)
  }
}

async function loadQuery(): Promise<string> {
  if (process.env.NODE_ENV === 'production' && productionQuery) return productionQuery
  const source = await readFile(
    path.join(process.cwd(), 'sql', 'resolve_audit_display_names.sql'),
    'utf8'
  )
  const markerIndex = source.indexOf(APP_QUERY_MARKER)
  if (markerIndex < 0) {
    throw new Error('В sql/resolve_audit_display_names.sql отсутствует APP_QUERY_START.')
  }
  const query = source.slice(markerIndex + APP_QUERY_MARKER.length)
  if (process.env.NODE_ENV === 'production') productionQuery = query
  return query
}

function idsToXml(values: Set<number>): string {
  return `<ids>${[...values].map((id) => `<id v="${id}" />`).join('')}</ids>`
}

export async function resolveAuditDisplayNames(
  executor: { request(): sql.Request },
  events: ScheduleAuditEvent[]
): Promise<AuditDisplayNames> {
  const ids = collectAuditDisplayIds(events)
  if (Object.values(ids).every((values) => values.size === 0)) {
    return emptyAuditDisplayNames()
  }

  const result = await executor
    .request()
    .input('prepod_ids_xml', sql.NVarChar(sql.MAX), idsToXml(ids.prepod))
    .input('audience_ids_xml', sql.NVarChar(sql.MAX), idsToXml(ids.audience))
    .input('subject_ids_xml', sql.NVarChar(sql.MAX), idsToXml(ids.subject))
    .input('class_type_ids_xml', sql.NVarChar(sql.MAX), idsToXml(ids.class_type))
    .input('room_ids_xml', sql.NVarChar(sql.MAX), idsToXml(ids.room))
    .query<{ entity_kind: NameKind; id: number; display_name: string }>(await loadQuery())

  const names = emptyAuditDisplayNames()
  for (const row of result.recordset ?? []) {
    if (!names[row.entity_kind] || row.display_name == null) continue
    names[row.entity_kind].set(Number(row.id), String(row.display_name))
  }
  return names
}
