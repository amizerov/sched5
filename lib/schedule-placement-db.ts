import 'server-only'

import { readFileSync } from 'fs'
import path from 'path'
import sql from 'mssql'
import { getDbPool } from '@/lib/db'
import { getRoomOptions } from '@/lib/rooms'
import {
  buildPlacementCheck,
  parseRoomCapacity,
  positivePlacementCount,
  resolveListenerCount,
  type PlacementCheck,
  type PlacementConflictRow
} from '@/lib/schedule-placement'

interface RequestProvider {
  request(): sql.Request
}

const checkPlacementSqlPath = path.join(process.cwd(), 'sql', 'check_schedule_placement.sql')
const productionCheckPlacementSql = process.env.NODE_ENV === 'production'
  ? readFileSync(checkPlacementSqlPath, 'utf8')
  : null

function getCheckPlacementSql(): string {
  const sqlFile = productionCheckPlacementSql ?? readFileSync(checkPlacementSqlPath, 'utf8')
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(checkPlacementSqlPath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

export interface CheckPlacementInput {
  scheduleId?: number | null
  seriesId?: number | null
  timetableId?: number | null
  startDt: Date
  endDt: Date
  roomId?: number | null
  roomName?: string | null
  teacherIds: number[]
  audienceIds: number[]
  facultyId?: number | null
  listenerCountFallback?: number | null
  roomCapacityFallback?: number | null
}

function positiveIds(values: Array<number | string | null | undefined>): number[] {
  return Array.from(new Set(values
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value) && value > 0)))
}

function idsXml(values: number[], elementName: string): string {
  return `<ids>${values.map((value) => `<${elementName} id="${value}" />`).join('')}</ids>`
}

async function getRoomCapacity(
  roomId: number | null,
  facultyId?: number | null,
  roomName?: string | null,
  fallback?: number | null
): Promise<number | null> {
  const suppliedCapacity = positivePlacementCount(fallback)
  const labelCapacity = parseRoomCapacity(roomName)
  const knownCapacity = suppliedCapacity ?? labelCapacity
  if (knownCapacity != null || roomId == null) return knownCapacity

  try {
    const rooms = await getRoomOptions(facultyId == null ? undefined : facultyId)
    const room = rooms.find((candidate) => Number(candidate.id) === roomId)
    return positivePlacementCount(room?.capacity) ?? suppliedCapacity ?? labelCapacity
  } catch (error) {
    console.warn('Room capacity check skipped because the room catalog is unavailable', error)
    return suppliedCapacity ?? labelCapacity
  }
}

export async function checkPlacement(
  input: CheckPlacementInput,
  provider?: RequestProvider
): Promise<PlacementCheck> {
  const db = provider ?? await getDbPool()
  const teacherIds = positiveIds(input.teacherIds)
  const audienceIds = positiveIds(input.audienceIds)
  const scheduleId = Number.isSafeInteger(Number(input.scheduleId)) && Number(input.scheduleId) > 0
    ? Number(input.scheduleId)
    : null
  const roomId = Number.isSafeInteger(Number(input.roomId)) && Number(input.roomId) > 0
    ? Number(input.roomId)
    : null
  const seriesId = Number.isSafeInteger(Number(input.seriesId)) && Number(input.seriesId) > 0
    ? Number(input.seriesId)
    : null
  const timetableId = Number.isSafeInteger(Number(input.timetableId)) && Number(input.timetableId) > 0
    ? Number(input.timetableId)
    : null

  const request = db.request()
    .input('schedule_id', sql.Int, scheduleId)
    .input('series_id', sql.Int, seriesId)
    .input('timetable_id', sql.Int, timetableId)
    .input('start_dt', sql.DateTime2, input.startDt)
    .input('end_dt', sql.DateTime2, input.endDt)
    .input('room_id', sql.Int, roomId)
    .input('teacher_ids_xml', sql.NVarChar(sql.MAX), idsXml(teacherIds, 'teacher'))
    .input('audience_ids_xml', sql.NVarChar(sql.MAX), idsXml(audienceIds, 'audience'))

  const result = await request.query(getCheckPlacementSql())

  const recordsets = result.recordsets as unknown as any[][]
  const countRow = recordsets[0]?.[0] as {
    actual_listener_count?: number
    expected_listener_count?: number
  } | undefined
  const actualListenerCount = Number(countRow?.actual_listener_count) || 0
  const expectedListenerCount = Number(countRow?.expected_listener_count) || 0
  const listenerCount = resolveListenerCount(
    actualListenerCount,
    expectedListenerCount,
    audienceIds.length > 0 ? null : input.listenerCountFallback
  )

  const conflicts: PlacementConflictRow[] = (recordsets[1] ?? []).map((row: any) => ({
    scheduleId: Number(row.schedule_id),
    seriesName: String(row.series_name ?? ''),
    startDt: row.start_dt,
    endDt: row.end_dt,
    roomConflict: Boolean(row.room_conflict),
    teacherOverlapCount: Number(row.teacher_overlap_count) || 0,
    studentOverlapCount: Number(row.student_overlap_count) || 0,
    audienceOverlapCount: Number(row.audience_overlap_count) || 0
  }))

  const roomCapacity = await getRoomCapacity(
    roomId,
    input.facultyId,
    input.roomName,
    input.roomCapacityFallback
  )

  const placementCheck = buildPlacementCheck({
    startDt: input.startDt,
    endDt: input.endDt,
    roomId,
    roomName: input.roomName,
    teacherIds,
    audienceIds,
    listenerCount,
    roomCapacity,
    conflicts
  })

  return {
    ...placementCheck,
    listenerCount,
    roomCapacity
  }
}
