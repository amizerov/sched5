import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDbPool, getMsuSchedDbPool, sql } from './db'
import { resolveSeriesEducationalPlans, resolveSeriesTimeScope } from './education-level-server'
import {
  resolveBellSchemaForDayFromEvidence,
  resolveTimeProfileFromCandidates,
  type BellSchemaForDayResolution,
  type BellSchemaSlotResolution,
  type TimeProfileForSeriesResolution,
  type TimeProfileRecord,
  type TimeProfileResolution,
  type TimeProfileScope
} from './time-profiles'

const APP_QUERY_MARKER = '-- APP_QUERY_BEGIN'
const queryCache = new Map<string, string>()

async function loadQuery(fileName: string): Promise<string> {
  if (process.env.NODE_ENV === 'production' && queryCache.has(fileName)) return queryCache.get(fileName)!
  const source = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
  const markerIndex = source.indexOf(APP_QUERY_MARKER)
  if (markerIndex < 0) throw new Error(`В ${fileName} отсутствует маркер ${APP_QUERY_MARKER}`)
  const query = source.slice(markerIndex + APP_QUERY_MARKER.length).trim()
  if (process.env.NODE_ENV === 'production') queryCache.set(fileName, query)
  return query
}

function positiveInt(value: unknown): number | null {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

function toHHmm(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  }
  const match = String(value ?? '').match(/(\d{1,2}):(\d{2})/)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
}

function mapProfile(row: any): TimeProfileRecord | null {
  const id = positiveInt(row.id)
  const timetableId = positiveInt(row.timetable_id)
  if (!id || !timetableId) return null
  const educationLevelId = positiveInt(row.education_level_id)
  return {
    id,
    timetableId,
    name: String(row.name ?? '').trim() || `Профиль ${id}`,
    educationLevelId: educationLevelId === 1 || educationLevelId === 2 || educationLevelId === 3
      ? educationLevelId
      : null,
    courseNo: positiveInt(row.course_no),
    educationFormId: positiveInt(row.education_form_id),
    defaultBellSchemaId: positiveInt(row.default_bell_schema_id),
    rowVersion: row.row_version == null ? null : String(row.row_version)
  }
}

async function fetchProfileCandidates(args: {
  timetableId: number
  scope?: TimeProfileScope | null
}): Promise<{ exactProfiles: TimeProfileRecord[]; defaultProfiles: TimeProfileRecord[] }> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('timetable_id', sql.Int, args.timetableId)
    .input('education_level_id', sql.Int, args.scope?.educationLevelId ?? null)
    .input('course_no', sql.Int, args.scope?.courseNo ?? null)
    .input('education_form_id', sql.Int, args.scope?.educationFormId ?? null)
    .query(await loadQuery('resolve_time_profile.sql'))
  const exactProfiles: TimeProfileRecord[] = []
  const defaultProfiles: TimeProfileRecord[] = []
  for (const row of result.recordset ?? []) {
    const profile = mapProfile(row)
    if (!profile) continue
    if (String(row.profile_kind) === 'exact') exactProfiles.push(profile)
    if (String(row.profile_kind) === 'default') defaultProfiles.push(profile)
  }
  return { exactProfiles, defaultProfiles }
}

export async function resolveTimeProfile(scope: TimeProfileScope): Promise<TimeProfileResolution> {
  const candidates = await fetchProfileCandidates({ timetableId: scope.timetableId, scope })
  return resolveTimeProfileFromCandidates({ scopeStatus: 'resolved', ...candidates })
}

export async function resolveTimeProfileForSeries(seriesId: number): Promise<TimeProfileForSeriesResolution> {
  const scopeResolution = await resolveSeriesTimeScope(seriesId)
  if (scopeResolution.status === 'ambiguous') {
    return {
      scopeResolution,
      profileResolution: resolveTimeProfileFromCandidates({ scopeStatus: 'ambiguous' })
    }
  }
  if (scopeResolution.status === 'resolved') {
    return { scopeResolution, profileResolution: await resolveTimeProfile(scopeResolution.scope) }
  }

  const planSet = await resolveSeriesEducationalPlans(seriesId)
  if (!planSet.timetableId || !planSet.timetableExists) {
    return {
      scopeResolution,
      profileResolution: resolveTimeProfileFromCandidates({ scopeStatus: 'unresolved', defaultProfiles: [] })
    }
  }
  const candidates = await fetchProfileCandidates({ timetableId: planSet.timetableId, scope: null })
  return {
    scopeResolution,
    profileResolution: resolveTimeProfileFromCandidates({
      scopeStatus: 'unresolved',
      defaultProfiles: candidates.defaultProfiles
    })
  }
}

export async function resolveBellSchemaForDay(args: {
  profileId: number
  dayOfWeek: number
}): Promise<BellSchemaForDayResolution> {
  const profileId = positiveInt(args.profileId)
  const dayOfWeek = Number(args.dayOfWeek)
  if (!profileId || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 5) {
    return { status: 'unresolved_day', source: null, bellSchemaId: null, bellSchemaName: null, slots: [] }
  }
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('profile_id', sql.Int, profileId)
    .input('day_of_week', sql.TinyInt, dayOfWeek)
    .query(await loadQuery('resolve_time_profile_day.sql'))
  const rows = result.recordset ?? []
  const first = rows[0]
  const effectiveBellSchemaId = positiveInt(first?.effective_bell_schema_id)
  const slots: BellSchemaSlotResolution[] = rows.flatMap((row: any) => {
    const paraNumId = positiveInt(row.para_num_id)
    const paraNum = positiveInt(row.para_num)
    const startTime = toHHmm(row.start_time)
    const endTime = toHHmm(row.end_time)
    return paraNumId && paraNum && startTime && endTime
      ? [{ paraNumId, paraNum, startTime, endTime }]
      : []
  })
  return resolveBellSchemaForDayFromEvidence({
    profileFound: rows.length > 0 && Number(first?.profile_found) === 1,
    hasDayRow: Number(first?.has_day_row) === 1,
    dayBellSchemaId: positiveInt(first?.day_bell_schema_id),
    defaultBellSchemaId: positiveInt(first?.default_bell_schema_id),
    effectiveBellSchemaId,
    effectiveBellSchemaName: effectiveBellSchemaId
      ? String(first?.bell_schema_name ?? '').trim() || `Схема ${effectiveBellSchemaId}`
      : null,
    slots
  })
}

export async function validateEducationFormId(educationFormId: number): Promise<boolean> {
  const normalizedId = positiveInt(educationFormId)
  if (!normalizedId) return false
  const pool = await getDbPool()
  const result = await pool.request()
    .input('education_form_id', sql.Int, normalizedId)
    .query(await loadQuery('validate_education_form_id.sql'))
  return Number(result.recordset?.[0]?.education_form_exists) === 1
}
