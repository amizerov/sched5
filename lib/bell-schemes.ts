import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getMsuSchedDbPool, sql } from '@/lib/db'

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
  timeSlots: BellSchemeSlot[]
  seriesCount: number
  slotCount: number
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

export async function fetchBellSchemes(includeUsage = false): Promise<BellSchemeRecord[]> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('include_usage', sql.Bit, includeUsage)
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
  slots: BellSchemeSlot[]
}): Promise<number> {
  const slotsXml = `<slots>${input.slots.map((slot) => (
    `<slot paraNumId="${slot.paraNumId}" start="${slot.startTime}" end="${slot.endTime}" />`
  )).join('')}</slots>`
  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('bell_schema_id', sql.Int, input.id)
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
