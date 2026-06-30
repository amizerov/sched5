import { getDbPool, sql } from '@/lib/db'
import mysql from '@/lib/mysql'

interface RoomRow {
  room_id: number
  room_number: string | null
  room_name: string | null
  building_name: string | null
  building_short: string | null
  capacity: number | null
  capacity_types: string | null
}

interface SeriesSlotRoomRow {
  room_id: number | null
  room_name: string | null
}

export interface RoomOption {
  id: number
  label: string
  value: string
  subtitle?: string
  roomNumber?: string | null
  roomName?: string | null
  buildingName?: string | null
  buildingShort?: string | null
  capacity?: number | null
  capacityTypes?: string | null
}

function normalizeRoomLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
}

function isRoomCatalogConnectionError(error: unknown): boolean {
  const code = typeof error === 'object' && error != null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : ''

  return ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT'].includes(code)
}

function toRoomCatalogErrorMessage(error: unknown): string {
  if (isRoomCatalogConnectionError(error)) {
    return 'Каталог аудиторий недоступен: не удалось подключиться к БД аудиторного фонда'
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim()
  }

  return 'Не удалось загрузить список аудиторий'
}

function formatRoomLabel(row: RoomRow): string {
  const roomToken = row.room_number?.trim() || row.room_name?.trim() || `#${row.room_id}`
  const buildingToken = row.building_short?.trim() || row.building_name?.trim()
  const capacityToken = row.capacity && row.capacity > 0 ? ` (${row.capacity} мест)` : ''

  if (buildingToken) {
    return `Ауд. ${roomToken}, ${buildingToken}${capacityToken}`
  }

  return `Ауд. ${roomToken}${capacityToken}`
}

function formatRoomSubtitle(row: RoomRow): string | undefined {
  const parts = [row.capacity_types?.trim(), row.building_name?.trim()].filter(Boolean)
  return parts.length > 0 ? parts.join(' • ') : undefined
}

function dedupeRoomOptions(options: RoomOption[]): RoomOption[] {
  const seen = new Set<string>()

  return options.filter((option) => {
    const key = `${Number(option.id) || 0}|${normalizeRoomLabel(option.value)}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

async function getMysqlRoomOptions(facultyId?: number): Promise<RoomOption[]> {
  const params: Array<number> = []
  const facultyFilter = Number.isFinite(Number(facultyId)) && Number(facultyId) > 0
    ? ' AND r.msu_faculty_id = ?'
    : ''

  if (facultyFilter) {
    params.push(Number(facultyId))
  }

  const [rows] = await mysql.query(
    `
      SELECT
        r.room_id,
        r.room_number,
        r.name AS room_name,
        b.name AS building_name,
        b.name_short AS building_short,
        MAX(CASE WHEN rctp.is_primary = 1 THEN rctp.seats_number END) AS capacity,
        GROUP_CONCAT(DISTINCT ct.name_short ORDER BY ct.name_short SEPARATOR ', ') AS capacity_types
      FROM room r
      INNER JOIN building b ON b.building_id = r.building_id
      LEFT JOIN room_capacity_type_pivot rctp
        ON rctp.room_id = r.room_id
       AND rctp.is_deleted = 0
      LEFT JOIN capacity_type ct ON ct.capacity_type_id = rctp.capacity_type_id
      WHERE r.is_deleted = 0
      ${facultyFilter}
      GROUP BY
        r.room_id,
        r.room_number,
        r.name,
        b.name,
        b.name_short
      ORDER BY
        COALESCE(b.name_short, b.name, ''),
        COALESCE(r.room_number, r.name, '')
      `,
      params
  )

  return (rows as RoomRow[]).map((row) => ({
    id: row.room_id,
    label: formatRoomLabel(row),
    value: formatRoomLabel(row),
    subtitle: formatRoomSubtitle(row),
    roomNumber: row.room_number,
    roomName: row.room_name,
    buildingName: row.building_name,
    buildingShort: row.building_short,
    capacity: row.capacity,
    capacityTypes: row.capacity_types
  }))
}

async function getSeriesSlotRoomOptions(facultyId?: number): Promise<RoomOption[]> {
  const pool = await getDbPool()
  const request = pool.request()
  const hasFacultyFilter = Number.isFinite(Number(facultyId)) && Number(facultyId) > 0

  if (hasFacultyFilter) {
    request.input('faculty_id', sql.Int, Number(facultyId))
  }

  const result = await request.query(`
    SELECT DISTINCT
      ss.room_id,
      ss.room_name
    FROM msu_sched.dbo.SeriesSlot ss
    INNER JOIN msu_sched.dbo.Series s ON s.id = ss.series_id
    LEFT JOIN msu_sched.dbo.Timetable t ON t.id = s.timetable_id
    WHERE ss.room_id IS NOT NULL
      AND ss.room_name IS NOT NULL
      AND LTRIM(RTRIM(ss.room_name)) <> N''
      ${hasFacultyFilter ? 'AND t.facultet_id = @faculty_id' : ''}
    ORDER BY ss.room_name
  `)

  return dedupeRoomOptions(
    (result.recordset as SeriesSlotRoomRow[]).map((row) => ({
      id: Number(row.room_id),
      label: String(row.room_name ?? '').trim(),
      value: String(row.room_name ?? '').trim(),
      subtitle: 'Источник: сохраненные шаблоны'
    }))
    .filter((room) => Number.isFinite(Number(room.id)) && Number(room.id) > 0 && room.value)
  )
}

export async function getRoomOptions(facultyId?: number): Promise<RoomOption[]> {
  try {
    return dedupeRoomOptions(await getMysqlRoomOptions(facultyId))
  } catch (error) {
    try {
      const fallbackRooms = await getSeriesSlotRoomOptions(facultyId)
      if (fallbackRooms.length > 0) {
        return fallbackRooms
      }
    } catch (fallbackError) {
      throw new Error(toRoomCatalogErrorMessage(fallbackError))
    }

    throw new Error(toRoomCatalogErrorMessage(error))
  }
}

export async function resolveRoomIdByLabel(roomLabel: string, facultyId?: number): Promise<number | null> {
  const normalizedLabel = normalizeRoomLabel(String(roomLabel ?? ''))
  if (!normalizedLabel) return null

  const roomOptions = await getRoomOptions(facultyId)
  const matchedRoom = roomOptions.find((room) => normalizeRoomLabel(room.value) === normalizedLabel)

  if (!matchedRoom) return null

  const roomId = Number(matchedRoom.id)
  return Number.isFinite(roomId) && roomId > 0 ? roomId : null
}

export async function resolveRoomLabelById(roomId: number | string | null | undefined, facultyId?: number): Promise<string | null> {
  const normalizedRoomId = Number(roomId)
  if (!Number.isFinite(normalizedRoomId) || normalizedRoomId <= 0) return null

  const roomOptions = await getRoomOptions(facultyId)
  const matchedRoom = roomOptions.find((room) => Number(room.id) === normalizedRoomId)

  return matchedRoom?.value?.trim() || matchedRoom?.label?.trim() || null
}
