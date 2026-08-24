import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDbPool, getMsuSchedDbPool, sql } from '@/lib/db'
import { requireExpectedRowVersion, rowVersionToHex } from '@/lib/row-version'
import { validateEducationFormId } from '@/lib/time-profile-server'
import {
  buildTimeProfileDaysXml,
  TIME_PROFILE_DAYS,
  validateTimeProfileReferenceEvidence,
  type NormalizedTimeProfileInput,
  type TimeProfileDayMode,
  type TimeProfileDayOfWeek
} from '@/lib/time-profile-admin-model'

const APP_QUERY_MARKER = '-- APP_QUERY_BEGIN'
const queryCache = new Map<string, string>()

export type TimeProfileDayRecord = {
  dayOfWeek: TimeProfileDayOfWeek
  mode: TimeProfileDayMode
  bellSchemaId: number | null
  bellSchemaName: string | null
}

export type TimeProfileAdminRecord = {
  id: number
  timetableId: number
  name: string
  scopeKind: 'default' | 'exact'
  educationLevelId: number | null
  educationLevelName: string | null
  courseNo: number | null
  educationFormId: number | null
  educationFormName: string | null
  defaultBellSchemaId: number | null
  defaultBellSchemaName: string | null
  rowVersion: string
  days: TimeProfileDayRecord[]
}

export type TimeProfileReferenceOption = { id: number; name: string }
export type TimeProfileOptions = {
  educationLevels: TimeProfileReferenceOption[]
  educationForms: TimeProfileReferenceOption[]
  bellSchemas: TimeProfileReferenceOption[]
}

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
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function optionalText(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return text || null
}

export async function fetchTimeProfiles(args: {
  timetableId: number
  profileId?: number | null
}): Promise<TimeProfileAdminRecord[]> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('timetable_id', sql.Int, args.timetableId)
    .input('profile_id', sql.Int, args.profileId ?? null)
    .query(await loadQuery('fetch_timetable_time_profiles.sql'))

  const profiles = new Map<number, TimeProfileAdminRecord>()
  for (const row of result.recordset ?? []) {
    const id = positiveInt(row.id)
    const timetableId = positiveInt(row.timetable_id)
    const version = rowVersionToHex(row.row_version)
    if (!id || !timetableId || !version) continue
    let profile = profiles.get(id)
    if (!profile) {
      const educationLevelId = positiveInt(row.education_level_id)
      profile = {
        id,
        timetableId,
        name: optionalText(row.name) ?? `Профиль ${id}`,
        scopeKind: educationLevelId == null ? 'default' : 'exact',
        educationLevelId,
        educationLevelName: optionalText(row.education_level_name),
        courseNo: positiveInt(row.course_no),
        educationFormId: positiveInt(row.education_form_id),
        educationFormName: optionalText(row.education_form_name),
        defaultBellSchemaId: positiveInt(row.default_bell_schema_id),
        defaultBellSchemaName: optionalText(row.default_bell_schema_name),
        rowVersion: version,
        days: TIME_PROFILE_DAYS.map((dayOfWeek) => ({
          dayOfWeek,
          mode: 'default',
          bellSchemaId: null,
          bellSchemaName: null
        }))
      }
      profiles.set(id, profile)
    }

    const dayOfWeek = Number(row.day_of_week)
    if (!TIME_PROFILE_DAYS.includes(dayOfWeek as TimeProfileDayOfWeek)) continue
    const bellSchemaId = positiveInt(row.day_bell_schema_id)
    profile.days[dayOfWeek] = {
      dayOfWeek: dayOfWeek as TimeProfileDayOfWeek,
      mode: bellSchemaId == null ? 'no_guides' : 'schema',
      bellSchemaId,
      bellSchemaName: optionalText(row.day_bell_schema_name)
    }
  }
  return Array.from(profiles.values())
}

export async function fetchTimeProfileIdentity(profileId: number): Promise<{
  id: number
  timetableId: number
  rowVersion: string
} | null> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('profile_id', sql.Int, profileId)
    .query(await loadQuery('fetch_time_profile_identity.sql'))
  const row = result.recordset?.[0]
  const id = positiveInt(row?.id)
  const timetableId = positiveInt(row?.timetable_id)
  const rowVersion = rowVersionToHex(row?.row_version)
  return id && timetableId && rowVersion ? { id, timetableId, rowVersion } : null
}

export async function fetchTimeProfileOptions(): Promise<TimeProfileOptions> {
  const [msuPool, newStudPool] = await Promise.all([getMsuSchedDbPool(), getDbPool()])
  const [msuResult, formsResult] = await Promise.all([
    msuPool.request().query(await loadQuery('fetch_time_profile_options.sql')),
    newStudPool.request().query(await loadQuery('fetch_education_form_options.sql'))
  ])
  const msuRecordsets = msuResult.recordsets as sql.IRecordSet<any>[]
  const toOptions = (rows: any[]): TimeProfileReferenceOption[] => rows.flatMap((row) => {
    const id = positiveInt(row.id)
    const name = optionalText(row.name)
    return id && name ? [{ id, name }] : []
  })
  return {
    educationLevels: toOptions(msuRecordsets[0] ?? []),
    bellSchemas: toOptions(msuRecordsets[1] ?? []),
    educationForms: toOptions(formsResult.recordset ?? [])
  }
}

function bellSchemaIdsXml(input: NormalizedTimeProfileInput): string {
  const ids = new Set<number>()
  if (input.defaultBellSchemaId) ids.add(input.defaultBellSchemaId)
  for (const day of input.days) if (day.bellSchemaId) ids.add(day.bellSchemaId)
  return `<ids>${Array.from(ids).map((id) => `<id value="${id}" />`).join('')}</ids>`
}

export async function validateTimeProfileReferences(input: NormalizedTimeProfileInput): Promise<string | null> {
  const [pool, educationFormExists] = await Promise.all([
    getMsuSchedDbPool(),
    input.educationFormId == null ? Promise.resolve(true) : validateEducationFormId(input.educationFormId)
  ])
  const result = await pool.request()
    .input('timetable_id', sql.Int, input.timetableId)
    .input('education_level_id', sql.Int, input.educationLevelId)
    .input('bell_schema_ids_xml', sql.NVarChar(sql.MAX), bellSchemaIdsXml(input))
    .query(await loadQuery('validate_time_profile_references.sql'))
  const row = result.recordset?.[0]
  const missingBellSchemaCount = Number(row?.missing_bell_schema_count)
  return validateTimeProfileReferenceEvidence({
    timetableExists: Number(row?.timetable_exists) === 1,
    educationLevelExists: Number(row?.education_level_exists) === 1,
    educationFormExists,
    missingBellSchemaCount: Number.isSafeInteger(missingBellSchemaCount) ? missingBellSchemaCount : 1
  })
}

function bindMutation(request: sql.Request, input: NormalizedTimeProfileInput): sql.Request {
  return request
    .input('timetable_id', sql.Int, input.timetableId)
    .input('name', sql.NVarChar(255), input.name)
    .input('education_level_id', sql.Int, input.educationLevelId)
    .input('course_no', sql.Int, input.courseNo)
    .input('education_form_id', sql.Int, input.educationFormId)
    .input('default_bell_schema_id', sql.Int, input.defaultBellSchemaId)
    .input('days_xml', sql.NVarChar(sql.MAX), buildTimeProfileDaysXml(input.days))
}

export async function insertTimeProfile(input: NormalizedTimeProfileInput): Promise<{ id: number; rowVersion: string }> {
  const pool = await getMsuSchedDbPool()
  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const result = await bindMutation(transaction.request(), input)
      .query(await loadQuery('create_timetable_time_profile.sql'))
    const id = positiveInt(result.recordset?.[0]?.id)
    const rowVersion = rowVersionToHex(result.recordset?.[0]?.row_version)
    if (!id || !rowVersion) throw new Error('База данных не вернула созданный профиль.')
    await transaction.commit()
    return { id, rowVersion }
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

export async function updateTimeProfileRecord(args: {
  id: number
  rowVersion: string
  input: NormalizedTimeProfileInput
}): Promise<{ id: number; rowVersion: string }> {
  const pool = await getMsuSchedDbPool()
  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const result = await bindMutation(transaction.request(), args.input)
      .input('profile_id', sql.Int, args.id)
      .input('expected_row_version', sql.VarBinary(8), requireExpectedRowVersion(args.rowVersion, 'TimeProfile'))
      .query(await loadQuery('update_timetable_time_profile.sql'))
    const id = positiveInt(result.recordset?.[0]?.id)
    const rowVersion = rowVersionToHex(result.recordset?.[0]?.row_version)
    if (!id || !rowVersion) throw new Error('База данных не вернула обновлённый профиль.')
    await transaction.commit()
    return { id, rowVersion }
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}

export async function removeTimeProfile(args: {
  id: number
  timetableId: number
  rowVersion: string
}): Promise<void> {
  const pool = await getMsuSchedDbPool()
  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    await transaction.request()
      .input('profile_id', sql.Int, args.id)
      .input('timetable_id', sql.Int, args.timetableId)
      .input('expected_row_version', sql.VarBinary(8), requireExpectedRowVersion(args.rowVersion, 'TimeProfile'))
      .query(await loadQuery('delete_timetable_time_profile.sql'))
    await transaction.commit()
  } catch (error) {
    await transaction.rollback()
    throw error
  }
}
