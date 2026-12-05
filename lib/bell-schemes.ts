import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getMsuSchedDbPool, sql } from '@/lib/db'
import { getSessionFromCookies } from '@/lib/auth/session'

const APP_QUERY_MARKER = '-- APP_QUERY_BEGIN'
const queryCache = new Map<string, string>()

export type BellSchemeSlot = {
  paraNumId: number
  number: number
  startTime: string
  endTime: string
}

export type BellSchemeRecord = {
  id: number
  name: string
  description: string
  facultetId: number | null
  facultyName: string
  timeSlots: BellSchemeSlot[]
  seriesCount: number
  slotCount: number
}

export type BellSchemeFaculty = {
  id: number
  nfirm: number
  name: string
}

async function loadQuery(fileName: string): Promise<string> {
  if (process.env.NODE_ENV === 'production' && queryCache.has(fileName)) {
    return queryCache.get(fileName)!
  }
  const source = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
  const markerIndex = source.indexOf(APP_QUERY_MARKER)
  if (markerIndex < 0) throw new Error(`В ${fileName} отсутствует маркер ${APP_QUERY_MARKER}`)
  const query = source.slice(markerIndex + APP_QUERY_MARKER.length).trim()
  if (process.env.NODE_ENV === 'production') queryCache.set(fileName, query)
  return query
}

function toHHmm(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  }
  const match = String(value ?? '').match(/(\d{1,2}):(\d{2})/)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
}

export async function fetchBellSchemes(includeUsage = false, facultetId: number | null = null): Promise<BellSchemeRecord[]> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('include_usage', sql.Bit, includeUsage)
    .input('facultet_id', sql.Int, facultetId)
    .query(await loadQuery('fetch_bell_schemes.sql'))

  const schemes = new Map<number, BellSchemeRecord>()
  for (const row of result.recordset ?? []) {
    const id = Number(row.id)
    if (!Number.isSafeInteger(id) || id <= 0) continue
    let scheme = schemes.get(id)
    if (!scheme) {
      scheme = {
        id,
        name: String(row.name ?? '').trim() || `Схема ${id}`,
        description: String(row.description ?? '').trim(),
        facultetId: row.facultet_id == null ? null : Number(row.facultet_id),
        facultyName: String(row.faculty_name ?? '').trim() || 'Не назначен',
        timeSlots: [],
        seriesCount: Number(row.series_count) || 0,
        slotCount: Number(row.slot_count) || 0
      }
      schemes.set(id, scheme)
    }
    const paraNumId = Number(row.paraNum_id)
    const number = Number(row.para_number)
    const startTime = toHHmm(row.start_time)
    const endTime = toHHmm(row.end_time)
    if (Number.isSafeInteger(paraNumId) && paraNumId > 0 && startTime && endTime) {
      scheme.timeSlots.push({
        paraNumId,
        number: Number.isSafeInteger(number) && number > 0 ? number : scheme.timeSlots.length + 1,
        startTime,
        endTime
      })
    }
  }
  return Array.from(schemes.values())
}

export async function fetchBellSchemeFaculties(): Promise<BellSchemeFaculty[]> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request().query(`
    SELECT MAX(id) AS id, NFirm AS nfirm, MAX(CONVERT(nvarchar(255), [Name])) AS name
    FROM dbo.Facultet
    WHERE NFirm IS NOT NULL
    GROUP BY NFirm
    ORDER BY NFirm;
  `)
  return (result.recordset ?? []).map((row) => ({ id: Number(row.id), nfirm: Number(row.nfirm), name: String(row.name ?? '').trim() }))
}

export async function getCurrentUserFacultyId(): Promise<number | null> {
  const session = await getSessionFromCookies()
  if (!session?.userId || !session.login) return null
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('external_subject', sql.NVarChar(255), session.userId)
    .input('login', sql.NVarChar(255), session.login)
    .query(`
      SELECT TOP (1) faculty_id
      FROM dbo.AppUser
      WHERE is_active = 1
        AND (external_subject = @external_subject OR login = @login)
      ORDER BY CASE WHEN external_subject = @external_subject THEN 0 ELSE 1 END, id;
    `)
  const userNfirm = Number(result.recordset?.[0]?.faculty_id)
  if (!Number.isSafeInteger(userNfirm) || userNfirm <= 0) return null
  const faculty = await pool.request()
    .input('nfirm', sql.Int, userNfirm)
    .query(`SELECT TOP (1) id FROM dbo.Facultet WHERE NFirm = @nfirm`)
  const facultetId = Number(faculty.recordset?.[0]?.id)
  return Number.isSafeInteger(facultetId) && facultetId > 0 ? facultetId : null
}

export async function assertBellSchemasBelongToTimetable(timetableId: number, bellSchemaIds: number[]): Promise<void> {
  const ids = Array.from(new Set(bellSchemaIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)))
  if (ids.length === 0) return
  const idsXml = `<ids>${ids.map((id) => `<id value="${id}" />`).join('')}</ids>`
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('timetable_id', sql.Int, timetableId)
    .input('ids_xml', sql.NVarChar(sql.MAX), idsXml)
    .query(`
      DECLARE @ids XML = CONVERT(XML, @ids_xml);
      SELECT COUNT(*) AS invalid_count
      FROM @ids.nodes('/ids/id') AS source(node)
      LEFT JOIN dbo.BellSchema AS bs ON bs.id = source.node.value('@value', 'int')
      INNER JOIN dbo.Timetable AS t ON t.id = @timetable_id
      WHERE bs.id IS NULL OR bs.facultet_id <> t.facultet_id;
    `)
  if (Number(result.recordset?.[0]?.invalid_count) > 0) {
    throw new Error('Схема звонков принадлежит другому факультету или не существует.')
  }
}

export async function fetchParaNumbers(): Promise<Array<{ id: number; number: number }>> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request().query(`
    SELECT id, [Number] AS number
    FROM dbo.ParaNum
    ORDER BY [Number], id
  `)
  return (result.recordset ?? []).map((row) => ({ id: Number(row.id), number: Number(row.number) }))
}

export async function saveBellScheme(input: {
  id: number | null
  name: string
  description: string
  facultetId: number
  slots: BellSchemeSlot[]
}): Promise<number> {
  const slotsXml = `<slots>${input.slots.map((slot) => (
    `<slot paraNumId="${slot.paraNumId}" start="${slot.startTime}" end="${slot.endTime}" />`
  )).join('')}</slots>`
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('bell_schema_id', sql.Int, input.id)
    .input('facultet_id', sql.Int, input.facultetId)
    .input('name', sql.NVarChar(255), input.name)
    .input('description', sql.NVarChar(sql.MAX), input.description || null)
    .input('slots_xml', sql.NVarChar(sql.MAX), slotsXml)
    .query(await loadQuery('save_bell_scheme.sql'))
  return Number(result.recordset?.[0]?.id)
}

export async function deleteBellScheme(id: number): Promise<void> {
  const pool = await getMsuSchedDbPool()
  await pool.request()
    .input('bell_schema_id', sql.Int, id)
    .query(await loadQuery('delete_bell_scheme.sql'))
}
