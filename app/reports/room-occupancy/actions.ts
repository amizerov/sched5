'use server'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sql from 'mssql'

import { authorize } from '@/lib/auth/authorization'
import { getSchedTmpDbPool } from '@/lib/db'
import mysql from '@/lib/mysql'

export type RoomOccupancyPool = {
  id: number
  name: string
  academicYear: number
  period: number
  dateFrom: string | null
  dateTo: string | null
  status: number
  note: string | null
  loadsCount?: number
}

export type RoomOccupancyLesson = {
  id: number
  loadId: number
  facultyId: number
  course: number | null
  bellSchemaId: number | null
  dayOfWeek: number
  startTime: string
  endTime: string
  pairNo: number | null
  roomId: number | null
  roomText: string
  roomCapacity: number | null
  buildingId: number | null
  subjectId: number | null
  subjectText: string
  classTypeId: number | null
  classTypeText: string
  teacherId: number | null
  teacherText: string
  groupsText: string
  studentsCount: number | null
  weekParity: number
  startWeek: number | null
  endWeek: number | null
}

export type RoomOccupancyBellSchema = {
  id: number
  name: string
  description: string | null
  buildingId: number | null
  slots: RoomOccupancyBellSlot[]
}

export type RoomOccupancyBellSlot = {
  paraNumId: number
  pairNo: number
  startTime: string
  endTime: string
}

export type RoomOccupancyBuilding = {
  id: number
  name: string
  shortName: string
  address: string
  campusName: string
}

export type RoomOccupancyDataResult =
  | {
      success: true
      pools: RoomOccupancyPool[]
      selectedPool: RoomOccupancyPool | null
      bellSchemas: RoomOccupancyBellSchema[]
      buildings: RoomOccupancyBuilding[]
      lessons: RoomOccupancyLesson[]
    }
  | { success: false; message: string }

let queryText: string | null = null

async function getQueryText(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'fetch_room_occupancy.sql'), 'utf8')
  }
  queryText ??= await readFile(path.join(process.cwd(), 'sql', 'fetch_room_occupancy.sql'), 'utf8')
  return queryText
}

function positiveInteger(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function isoDate(value: unknown): string | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

function mapPool(row: Record<string, unknown>): RoomOccupancyPool {
  return {
    id: Number(row.id),
    name: String(row.name ?? '').trim() || `Пул #${row.id}`,
    academicYear: Number(row.academic_year),
    period: Number(row.period),
    dateFrom: isoDate(row.date_from),
    dateTo: isoDate(row.date_to),
    status: Number(row.status),
    note: String(row.note ?? '').trim() || null,
    loadsCount: row.loads_count == null ? undefined : Number(row.loads_count)
  }
}

export async function loadRoomOccupancyData(loadPoolIdValue?: number | null): Promise<RoomOccupancyDataResult> {
  try {
    await authorize({ permission: 'schedule.view', resource: { type: 'university' } })
    const loadPoolId = loadPoolIdValue == null ? null : positiveInteger(loadPoolIdValue)
    if (loadPoolIdValue != null && loadPoolId == null) return { success: false, message: 'Некорректный пул загрузки.' }

    const pool = await getSchedTmpDbPool()
    const [result, buildingResult] = await Promise.all([
      pool.request()
        .input('load_pool_id', sql.BigInt, loadPoolId)
        .query(await getQueryText()),
      mysql.execute(`
        SELECT
          b.building_id,
          b.name,
          b.name_short,
          b.address,
          c.name AS campus_name
        FROM building AS b
        LEFT JOIN campus AS c ON c.campus_id = b.campus_id
        WHERE b.is_deleted = 0
        ORDER BY c.name, b.name, b.building_id
      `)
    ])
    const sets = result.recordsets as Array<Array<Record<string, unknown>>>
    const pools = (sets[0] ?? []).map(mapPool)
    const selectedPool = sets[1]?.[0] ? mapPool(sets[1][0]) : null
    const bellSchemasById = new Map<number, RoomOccupancyBellSchema>()
    for (const row of sets[2] ?? []) {
      const id = positiveInteger(row.id)
      if (id == null) continue
      const schema = bellSchemasById.get(id) ?? {
        id,
        name: String(row.name ?? '').trim() || `Схема #${id}`,
        description: String(row.description ?? '').trim() || null,
        buildingId: positiveInteger(row.building_id),
        slots: []
      }
      const paraNumId = positiveInteger(row.para_num_id)
      const pairNo = positiveInteger(row.para_number)
      const startTime = String(row.start_time ?? '').trim()
      const endTime = String(row.end_time ?? '').trim()
      if (paraNumId != null && pairNo != null && startTime && endTime) {
        schema.slots.push({ paraNumId, pairNo, startTime, endTime })
      }
      bellSchemasById.set(id, schema)
    }
    const bellSchemas = [...bellSchemasById.values()]
    const buildings = (buildingResult[0] as Array<Record<string, unknown>>).flatMap((row): RoomOccupancyBuilding[] => {
      const id = positiveInteger(row.building_id)
      if (id == null) return []
      return [{
        id,
        name: String(row.name ?? '').trim() || String(row.name_short ?? '').trim() || `Здание #${id}`,
        shortName: String(row.name_short ?? '').trim(),
        address: String(row.address ?? '').trim(),
        campusName: String(row.campus_name ?? '').trim()
      }]
    })
    const lessons = (sets[3] ?? []).flatMap((row): RoomOccupancyLesson[] => {
      const id = positiveInteger(row.id)
      const loadId = positiveInteger(row.load_id)
      const facultyId = positiveInteger(row.faculty_id)
      const dayOfWeek = Number(row.day_of_week)
      const roomText = String(row.room_text ?? '').trim()
      if (!id || !loadId || !facultyId || !Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7 || !roomText) return []
      return [{
        id,
        loadId,
        facultyId,
        course: positiveInteger(row.course),
        bellSchemaId: positiveInteger(row.bell_schema_id),
        dayOfWeek,
        startTime: String(row.start_time ?? '').trim(),
        endTime: String(row.end_time ?? '').trim(),
        pairNo: positiveInteger(row.pair_no),
        roomId: positiveInteger(row.room_id),
        roomText,
        roomCapacity: row.room_capacity == null ? null : Number(row.room_capacity),
        buildingId: positiveInteger(row.building_id),
        subjectId: positiveInteger(row.subject_id),
        subjectText: String(row.subject_text ?? '').trim() || 'Занятие',
        classTypeId: positiveInteger(row.class_type_id),
        classTypeText: String(row.class_type_text ?? '').trim(),
        teacherId: positiveInteger(row.teacher_id),
        teacherText: String(row.teacher_text ?? '').trim(),
        groupsText: String(row.groups_text ?? '').trim(),
        studentsCount: row.students_count == null ? null : Number(row.students_count),
        weekParity: Number(row.week_parity) || 0,
        startWeek: positiveInteger(row.start_week),
        endWeek: positiveInteger(row.end_week)
      }]
    })

    return { success: true, pools, selectedPool, bellSchemas, buildings, lessons }
  } catch (error) {
    console.error('loadRoomOccupancyData error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось загрузить расписание аудиторий.' }
  }
}
