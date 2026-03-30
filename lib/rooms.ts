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

export interface RoomOption {
  id: number
  label: string
  value: string
  subtitle?: string
}

function normalizeRoomLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ')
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

export async function getRoomOptions(facultyId?: number): Promise<RoomOption[]> {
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
    subtitle: formatRoomSubtitle(row)
  }))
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