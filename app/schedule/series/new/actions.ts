'use server'

import { getDbPool, getMsuSchedDbPool } from '@/lib/db';
import { syncSeriesAudiences } from '@/lib/audiences'
import { getSeriesMetadataColumns } from '@/lib/seriesMetadata';
import { getSubjects } from '@/lib/subjects';
import { lockSeriesPlanLoadAssignments, upsertSeriesPlanLoadLink } from '@/lib/seriesPlanLoads'
import { validatePlanLoadAudienceAssignments, validatePlanLoadsForScheduling } from '@/lib/plan-load-validation'
import { resolvePlanLoadAudienceAssignments } from '@/lib/plan-load-audience-resolution'
import type { CommonSeriesPlanLoadInput } from '@/lib/plan-flow-types'
import { readFile } from 'fs/promises';
import sql from 'mssql';
import path from 'path';
import { classifyPlanLoadResolution, getPlanLoadCreationError } from '@/lib/plan-load-resolution'
import { checkPlacement } from '@/lib/schedule-placement-db'
import { collectRoomCapacityWarnings } from '@/lib/schedule-placement'
import { ensureScheduleRoomRefs } from '@/lib/schedule-room-refs'
import { authorize } from '@/lib/auth/authorization'
import { appendScheduleAuditEvent, getSeriesAuditSnapshot } from '@/lib/schedule-audit'
import { assertBellSchemasBelongToTimetable, fetchBellSchemes } from '@/lib/bell-schemes'
import type { BellSchedule } from '@/components/BellScheme'
import { normalizeSeriesPlacementMode, type SeriesPlacementMode } from '@/lib/series-placement-mode'
import { normalizeSeriesSlotIdForSave } from '@/lib/series-slot-identity'
import { normalizeSeriesSlotWriteTimeSemantics } from '@/lib/series-slot-time-override'
import { assertSeriesSubjectConsistency, ensureLocalSubjectFromNewStud } from '@/lib/subject-references'
import { durationToAcademicHours } from '@/lib/academic-hours'
import { hasAssignedPlanLoadComposition, isUnplacedSeriesDraft } from '@/lib/series-draft-readiness'
import { isoDateOnly } from '@/lib/date-only'
import { assertActiveLessonsInsidePeriod, calculatePeriodWeeks, findTemplateSlotOutsidePeriod } from '@/lib/series-period'

let getTermDatesSql: string | null = null
let checkCompTermVariableDisciplineSql: string | null = null
let fetchTeacherRegularBusySlotsSql: string | null = null
let fetchRoomRegularBusySlotsSql: string | null = null
let fetchStudentRegularBusySlotsSql: string | null = null
let fetchSeriesConflictContextSql: string | null = null
const tracedSeriesSaveStages = new Set([
  'sql.resolvePlanLoadAudienceAssignments',
  'sql.validatePlanLoadAudienceAssignments'
])

async function runSeriesSaveStage<T>(
  diagnosticId: string,
  stage: string,
  details: Record<string, unknown>,
  operation: () => Promise<T>
): Promise<T> {
  if (!tracedSeriesSaveStages.has(stage)) return operation()

  const startedAt = Date.now()
  console.info('[series-save] start', { diagnosticId, stage, ...details })
  try {
    const result = await operation()
    console.info('[series-save] finish', {
      diagnosticId,
      stage,
      elapsedMs: Date.now() - startedAt,
      ...details
    })
    return result
  } catch (error) {
    console.error('[series-save] error', {
      diagnosticId,
      stage,
      elapsedMs: Date.now() - startedAt,
      ...details,
      errorName: error instanceof Error ? error.name : null,
      errorMessage: error instanceof Error ? error.message : String(error)
    })
    throw error
  }
}

function getAppQuery(sqlFile: string, fileName: string): string {
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${fileName} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

async function getTermDatesSqlText(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'get_term_dates_from_graph.sql'), 'utf8')
  }

  if (!getTermDatesSql) {
    getTermDatesSql = await readFile(path.join(process.cwd(), 'sql', 'get_term_dates_from_graph.sql'), 'utf8')
  }

  return getTermDatesSql
}

async function getCheckCompTermVariableDisciplineSqlText(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'check_comp_term_variable_discipline.sql'), 'utf8')
  }

  if (!checkCompTermVariableDisciplineSql) {
    checkCompTermVariableDisciplineSql = await readFile(
      path.join(process.cwd(), 'sql', 'check_comp_term_variable_discipline.sql'),
      'utf8'
    )
  }

  return checkCompTermVariableDisciplineSql
}

async function getTeacherRegularBusySlotsSqlText(): Promise<string> {
  const fileName = 'fetch_teacher_regular_busy_slots.sql'
  if (process.env.NODE_ENV !== 'production') {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    return getAppQuery(sqlFile, fileName)
  }

  if (!fetchTeacherRegularBusySlotsSql) {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    fetchTeacherRegularBusySlotsSql = getAppQuery(sqlFile, fileName)
  }

  return fetchTeacherRegularBusySlotsSql
}

async function getRoomRegularBusySlotsSqlText(): Promise<string> {
  const fileName = 'fetch_room_regular_busy_slots.sql'
  if (process.env.NODE_ENV !== 'production') {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    return getAppQuery(sqlFile, fileName)
  }

  if (!fetchRoomRegularBusySlotsSql) {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    fetchRoomRegularBusySlotsSql = getAppQuery(sqlFile, fileName)
  }

  return fetchRoomRegularBusySlotsSql
}

async function getStudentRegularBusySlotsSqlText(): Promise<string> {
  const fileName = 'fetch_student_regular_busy_slots.sql'
  if (process.env.NODE_ENV !== 'production') {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    return getAppQuery(sqlFile, fileName)
  }

  if (!fetchStudentRegularBusySlotsSql) {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    fetchStudentRegularBusySlotsSql = getAppQuery(sqlFile, fileName)
  }

  return fetchStudentRegularBusySlotsSql
}

async function getSeriesConflictContextSqlText(): Promise<string> {
  const fileName = 'fetch_series_conflict_context.sql'
  if (process.env.NODE_ENV !== 'production') {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    return getAppQuery(sqlFile, fileName)
  }

  if (!fetchSeriesConflictContextSql) {
    const sqlFile = await readFile(path.join(process.cwd(), 'sql', fileName), 'utf8')
    fetchSeriesConflictContextSql = getAppQuery(sqlFile, fileName)
  }

  return fetchSeriesConflictContextSql
}

export interface TeacherRegularBusySlot {
  sourceSlotId: number
  prepodId: number
  day: number
  slot: number
  paraNum: number | null
  startTime: string
  endTime: string
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  seriesId: number
  seriesName: string
}

export type TeacherRegularBusySlotsResult =
  | { success: true; slots: TeacherRegularBusySlot[] }
  | { success: false; message: string; slots: [] }

export interface RoomRegularBusySlot {
  sourceSlotId: number
  roomId: number
  roomName: string
  roomNumber: string
  day: number
  slot: number
  paraNum: number | null
  startTime: string
  endTime: string
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  seriesId: number
  seriesName: string
}

export type RoomRegularBusySlotsResult =
  | { success: true; slots: RoomRegularBusySlot[] }
  | { success: false; message: string; slots: [] }

export interface StudentRegularConflict {
  sourceSlotId: number
  studentId: number
  studentName: string
  seriesId: number
  seriesName: string
  audienceId: number
  audienceName: string
}

export interface StudentRegularBusySlot {
  sourceSlotId: number
  seriesId: number
  seriesName: string
  day: number
  slot: number
  paraNum: number | null
  startTime: string
  endTime: string
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  busyStudentCount: number
  selectedStudentCount: number
  conflictingSeriesCount: number
  conflictingAudienceCount: number
  hasDirectMatch: boolean
  busyViaParentGroup: boolean
  busyViaStream: boolean
  conflicts: StudentRegularConflict[]
}

export type StudentRegularBusySlotsResult =
  | { success: true; slots: StudentRegularBusySlot[] }
  | { success: false; message: string; slots: [] }

export type SeriesConflictContext = {
  seriesId: number
  sourceSlotId: number
  subjectName: string
  lessonType: string | null
  courseNumber: number | null
  educPlanName: string | null
  day: number
  paraNum: number | null
  startTime: string
  endTime: string
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  roomName: string | null
  teachers: string[]
  listenerComposition: string
  listenerStudentCount: number
}

export type SeriesConflictContextResult =
  | { success: true; context: SeriesConflictContext }
  | { success: false; message: string; context: null }

export type BellSchedulesResult =
  | { success: true; schedules: BellSchedule[] }
  | { success: false; message: string; schedules: [] }

function toHHmm(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`
  }
  const match = String(value ?? '').match(/(\d{1,2}):(\d{2})/)
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : ''
}

function positiveIds(values: Array<number | string | null | undefined>): number[] {
  return Array.from(new Set(values
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value) && value > 0)))
}

function prepodIdsXml(values: number[]): string {
  return `<ids>${values.map((value) => `<prepod id="${value}" />`).join('')}</ids>`
}

function audienceIdsXml(values: number[]): string {
  return `<ids>${values.map((value) => `<audience id="${value}" />`).join('')}</ids>`
}

export async function getBellSchedules(input: { timetableId: number }): Promise<BellSchedulesResult> {
  try {
    const timetableId = Number(input.timetableId)
    if (!Number.isSafeInteger(timetableId) || timetableId <= 0) {
      return { success: false, message: 'Не выбрано расписание.', schedules: [] }
    }
    await authorize({ permission: 'schedule.edit', resource: { type: 'timetable', id: timetableId } })
    const pool = await getMsuSchedDbPool()
    const timetableResult = await pool.request().input('timetable_id', sql.Int, timetableId).query(`SELECT TOP (1) facultet_id FROM dbo.Timetable WHERE id = @timetable_id`)
    const facultetId = Number(timetableResult.recordset?.[0]?.facultet_id)
    if (!Number.isSafeInteger(facultetId) || facultetId <= 0) return { success: false, message: 'У расписания не определён факультет.', schedules: [] }
    const schemes = await fetchBellSchemes(false, facultetId)
    const relationTableExists = await pool.request().query(`SELECT CASE WHEN OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NULL THEN 0 ELSE 1 END AS configured`)
    const configured = Boolean(relationTableExists.recordset?.[0]?.configured)
    if (!configured) {
      return {
        success: true,
        schedules: schemes.filter((scheme) => scheme.timeSlots.length > 0).map((scheme) => ({
          id: scheme.id,
          name: scheme.name,
          isDefault: scheme.id === 1,
          timeSlots: scheme.timeSlots
        }))
      }
    }
    const relationResult = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('facultet_id', sql.Int, facultetId)
      .query(`
      SELECT link.bell_schema_id, link.is_default, link.sort_order
      FROM dbo.TimetableBellSchema AS link
      INNER JOIN dbo.BellSchema AS bs ON bs.id = link.bell_schema_id AND bs.facultet_id = @facultet_id
      -- WHERE timetable_id = @timetable_id (qualified below to avoid ambiguity)
      WHERE link.timetable_id = @timetable_id
      ORDER BY sort_order, bell_schema_id;
    `)
    const relations = new Map<number, { isDefault: boolean; sortOrder: number }>((relationResult.recordset ?? []).map((row: any) => [
      Number(row.bell_schema_id),
      { isDefault: Boolean(row.is_default), sortOrder: Number(row.sort_order) || 0 }
    ]))
    const availableSchemes = configured
      ? schemes.filter((scheme) => relations.has(scheme.id)).sort((left, right) => (relations.get(left.id)?.sortOrder ?? 0) - (relations.get(right.id)?.sortOrder ?? 0))
      : schemes
    return {
      success: true,
      schedules: availableSchemes.filter((scheme) => scheme.timeSlots.length > 0).map((scheme) => ({
        id: scheme.id,
        name: scheme.name,
        isDefault: relations.get(scheme.id)?.isDefault ?? false,
        timeSlots: scheme.timeSlots.map((slot) => ({
          paraNumId: slot.paraNumId,
          number: slot.number,
          startTime: slot.startTime,
          endTime: slot.endTime
        }))
      }))
    }
  } catch (error) {
    console.error('getBellSchedules error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось загрузить схемы звонков.', schedules: [] }
  }
}

export async function getTeacherRegularBusySlots(input: {
  timetableId: number
  prepodIds: Array<number | null>
  excludeSeriesId?: number | null
}): Promise<TeacherRegularBusySlotsResult> {
  try {
    const timetableId = Number(input.timetableId)
    const prepodIds = positiveIds(input.prepodIds)
    const excludeSeriesId = Number(input.excludeSeriesId)
    const normalizedExcludeSeriesId = Number.isSafeInteger(excludeSeriesId) && excludeSeriesId > 0
      ? excludeSeriesId
      : null

    if (!Number.isSafeInteger(timetableId) || timetableId <= 0 || prepodIds.length === 0) {
      return { success: true, slots: [] }
    }

    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('prepod_ids_xml', sql.NVarChar(sql.MAX), prepodIdsXml(prepodIds))
      .input('exclude_series_id', sql.Int, normalizedExcludeSeriesId)
      .query(await getTeacherRegularBusySlotsSqlText())

    return {
      success: true,
      slots: (result.recordset ?? []).map((row: any) => ({
        sourceSlotId: Number(row.source_slot_id),
        prepodId: Number(row.prepod_id),
        day: Number(row.day_of_week),
        slot: Number(row.slot_index),
        paraNum: row.para_num == null ? null : Number(row.para_num),
        startTime: toHHmm(row.start_time),
        endTime: toHHmm(row.end_time),
        startWeek: row.start_week == null ? null : Number(row.start_week),
        endWeek: row.end_week == null ? null : Number(row.end_week),
        skipWeeks: row.skip_weeks == null ? null : Number(row.skip_weeks),
        seriesId: Number(row.series_id),
        seriesName: String(row.series_name ?? '').trim()
      })).filter((slot) => (
        Number.isSafeInteger(slot.sourceSlotId)
        && slot.sourceSlotId > 0
        && Number.isInteger(slot.prepodId)
        && slot.prepodId > 0
        && Number.isInteger(slot.day)
        && slot.day >= 0
        && slot.day <= 5
        && Number.isInteger(slot.slot)
        && slot.slot >= 0
        && slot.slot <= 5
        && Number.isInteger(slot.seriesId)
        && slot.seriesId > 0
      ))
    }
  } catch (error) {
    console.error('Ошибка загрузки занятых клеток преподавателя:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось проверить занятость преподавателя',
      slots: []
    }
  }
}

export async function getRoomRegularBusySlots(input: {
  timetableId: number
  roomId: number | null
  excludeSeriesId?: number | null
}): Promise<RoomRegularBusySlotsResult> {
  try {
    const timetableId = Number(input.timetableId)
    const roomId = Number(input.roomId)
    const excludeSeriesId = Number(input.excludeSeriesId)
    const normalizedExcludeSeriesId = Number.isSafeInteger(excludeSeriesId) && excludeSeriesId > 0
      ? excludeSeriesId
      : null

    if (
      !Number.isSafeInteger(timetableId)
      || timetableId <= 0
      || !Number.isSafeInteger(roomId)
      || roomId <= 0
    ) {
      return { success: true, slots: [] }
    }

    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('room_id', sql.Int, roomId)
      .input('exclude_series_id', sql.Int, normalizedExcludeSeriesId)
      .query(await getRoomRegularBusySlotsSqlText())

    return {
      success: true,
      slots: (result.recordset ?? []).map((row: any) => ({
        sourceSlotId: Number(row.source_slot_id),
        roomId: Number(row.room_id),
        roomName: String(row.room_name ?? '').trim(),
        roomNumber: String(row.room_number ?? '').trim(),
        day: Number(row.day_of_week),
        slot: Number(row.slot_index),
        paraNum: row.para_num == null ? null : Number(row.para_num),
        startTime: toHHmm(row.start_time),
        endTime: toHHmm(row.end_time),
        startWeek: row.start_week == null ? null : Number(row.start_week),
        endWeek: row.end_week == null ? null : Number(row.end_week),
        skipWeeks: row.skip_weeks == null ? null : Number(row.skip_weeks),
        seriesId: Number(row.series_id),
        seriesName: String(row.series_name ?? '').trim()
      })).filter((slot) => (
        Number.isSafeInteger(slot.sourceSlotId)
        && slot.sourceSlotId > 0
        && Number.isInteger(slot.roomId)
        && slot.roomId > 0
        && Number.isInteger(slot.day)
        && slot.day >= 0
        && slot.day <= 5
        && Number.isInteger(slot.slot)
        && slot.slot >= 0
        && slot.slot <= 5
        && Number.isInteger(slot.seriesId)
        && slot.seriesId > 0
      ))
    }
  } catch (error) {
    console.error('Ошибка загрузки занятых клеток аудитории:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось проверить занятость аудитории',
      slots: []
    }
  }
}

export async function getStudentRegularBusySlots(input: {
  timetableId: number
  audienceIds: number[]
  excludeSeriesId?: number | null
}): Promise<StudentRegularBusySlotsResult> {
  try {
    const timetableId = Number(input.timetableId)
    const audienceIds = positiveIds(input.audienceIds)
    const excludeSeriesId = Number(input.excludeSeriesId)
    const normalizedExcludeSeriesId = Number.isSafeInteger(excludeSeriesId) && excludeSeriesId > 0
      ? excludeSeriesId
      : null

    if (!Number.isSafeInteger(timetableId) || timetableId <= 0 || audienceIds.length === 0) {
      return { success: true, slots: [] }
    }

    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('audience_ids_xml', sql.NVarChar(sql.MAX), audienceIdsXml(audienceIds))
      .input('exclude_series_id', sql.Int, normalizedExcludeSeriesId)
      .query(await getStudentRegularBusySlotsSqlText())

    const recordsets = result.recordsets as unknown as any[][]
    const occupancyDetailsBySourceSlot = new Map<number, StudentRegularConflict[]>()

    for (const row of recordsets[1] ?? []) {
      const sourceSlotId = Number(row.source_slot_id)
      if (!Number.isSafeInteger(sourceSlotId) || sourceSlotId <= 0) continue
      const details = occupancyDetailsBySourceSlot.get(sourceSlotId) ?? []
      details.push({
        sourceSlotId,
        studentId: Number(row.student_id),
        studentName: String(row.student_name ?? '').trim(),
        seriesId: Number(row.series_id),
        seriesName: String(row.series_name ?? '').trim(),
        audienceId: Number(row.root_audience_id),
        audienceName: String(row.conflicting_audience_name ?? '').trim()
      })
      occupancyDetailsBySourceSlot.set(sourceSlotId, details)
    }

    return {
      success: true,
      slots: (recordsets[0] ?? []).map((row: any) => {
        const sourceSlotId = Number(row.source_slot_id)
        const day = Number(row.day_of_week)
        const slot = Number(row.slot_index)
        return {
          sourceSlotId,
          seriesId: Number(row.series_id),
          seriesName: String(row.series_name ?? '').trim(),
          day,
          slot,
          paraNum: row.para_num == null ? null : Number(row.para_num),
          startTime: toHHmm(row.start_time),
          endTime: toHHmm(row.end_time),
          startWeek: row.start_week == null ? null : Number(row.start_week),
          endWeek: row.end_week == null ? null : Number(row.end_week),
          skipWeeks: row.skip_weeks == null ? null : Number(row.skip_weeks),
          busyStudentCount: Number(row.busy_student_count) || 0,
          selectedStudentCount: Number(row.selected_student_count) || 0,
          conflictingSeriesCount: Number(row.conflicting_series_count) || 0,
          conflictingAudienceCount: Number(row.conflicting_audience_count) || 0,
          hasDirectMatch: row.has_direct_match === 1,
          busyViaParentGroup: row.busy_via_parent_group === 1,
          busyViaStream: row.busy_via_stream === 1,
          conflicts: occupancyDetailsBySourceSlot.get(sourceSlotId) ?? []
        }
      }).filter((slot) => (
        Number.isSafeInteger(slot.sourceSlotId)
        && slot.sourceSlotId > 0
        && Number.isInteger(slot.day)
        && slot.day >= 0
        && slot.day <= 5
        && Number.isInteger(slot.slot)
        && slot.slot >= 0
        && slot.slot <= 5
        && (slot.busyStudentCount > 0 || slot.conflictingAudienceCount > 0)
      ))
    }
  } catch (error) {
    console.error('Ошибка загрузки занятых клеток студентов:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось проверить занятость студентов',
      slots: []
    }
  }
}

/** Loads the complete context of one conflicting SeriesSlot on demand. */
export async function getSeriesConflictContext(input: {
  timetableId: number
  seriesId: number
  sourceSlotId: number
}): Promise<SeriesConflictContextResult> {
  try {
    const timetableId = Number(input.timetableId)
    const seriesId = Number(input.seriesId)
    const sourceSlotId = Number(input.sourceSlotId)
    if (![timetableId, seriesId, sourceSlotId].every((value) => Number.isSafeInteger(value) && value > 0)) {
      return { success: false, message: 'Не удалось определить конфликтующее занятие.', context: null }
    }

    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('series_id', sql.Int, seriesId)
      .input('source_slot_id', sql.Int, sourceSlotId)
      .query(await getSeriesConflictContextSqlText())
    const recordsets = result.recordsets as unknown as Array<Array<Record<string, unknown>>>
    const row = recordsets[0]?.[0]
    if (!row) return { success: false, message: 'Конфликтующее занятие больше не найдено.', context: null }

    const names = (rows: Array<Record<string, unknown>> | undefined, field: string): string[] => Array.from(new Set(
      (rows ?? []).map((item) => String(item[field] ?? '').trim()).filter(Boolean)
    ))
    const audienceTypeLabel = (type: unknown): string => {
      switch (String(type ?? '').trim()) {
        case 'group': return 'Учебная группа'
        case 'subgroup': return 'Подгруппа'
        case 'stream': return 'Поток'
        case 'virtual': return 'Индивидуальный состав'
        default: return 'Состав'
      }
    }
    const linkedGroups = Array.from(new Map((recordsets[3] ?? []).map((item) => {
      const groupId = Number(item.group_id)
      const groupName = String(item.group_name ?? '').trim()
      const studentCount = Math.max(0, Number(item.student_count) || 0)
      return [`${groupId}:${groupName}`, { groupName, studentCount }] as const
    }).filter(([, group]) => Boolean(group.groupName))).values())
    const directGroups = Array.from(new Map((recordsets[2] ?? []).filter((item) => String(item.audience_type ?? '').trim() === 'group').map((item) => {
      const groupName = String(item.audience_name ?? '').trim()
      const actualCount = Math.max(0, Number(item.actual_member_count) || 0)
      const expectedCount = Math.max(0, Number(item.expected_count) || 0)
      return [groupName, { groupName, studentCount: actualCount > 0 ? actualCount : expectedCount }] as const
    }).filter(([groupName]) => Boolean(groupName))).values())
    const groups = linkedGroups.length ? linkedGroups : directGroups
    const audienceDescriptions = Array.from(new Set((recordsets[2] ?? []).map((item) => {
      const name = String(item.audience_name ?? '').trim()
      return name ? `${audienceTypeLabel(item.audience_type)}: ${name}` : ''
    }).filter(Boolean)))
    const rootListenerCount = (recordsets[2] ?? []).reduce((total, item) => {
      const actualCount = Math.max(0, Number(item.actual_member_count) || 0)
      const expectedCount = Math.max(0, Number(item.expected_count) || 0)
      return total + (actualCount > 0 ? actualCount : expectedCount)
    }, 0)
    const groupsStudentCount = groups.reduce((total, group) => total + group.studentCount, 0)
    const listenerStudentCount = rootListenerCount > 0 ? rootListenerCount : groupsStudentCount

    return {
      success: true,
      context: {
        seriesId: Number(row.series_id),
        sourceSlotId: Number(row.source_slot_id),
        subjectName: String(row.series_name ?? '').trim() || `Занятие #${seriesId}`,
        lessonType: String(row.class_type_name ?? '').trim() || null,
        courseNumber: row.kurs_number == null ? null : Number(row.kurs_number),
        educPlanName: String(row.educ_plan_name ?? '').trim() || null,
        day: Number(row.day_of_week),
        paraNum: row.para_num == null ? null : Number(row.para_num),
        startTime: toHHmm(row.start_time),
        endTime: toHHmm(row.end_time),
        startWeek: row.start_week == null ? null : Number(row.start_week),
        endWeek: row.end_week == null ? null : Number(row.end_week),
        skipWeeks: row.skip_weeks == null ? null : Number(row.skip_weeks),
        roomName: String(row.room_name ?? '').trim() || null,
        teachers: names(recordsets[1], 'prepod_name'),
        listenerComposition: groups.length
          ? groups.map((group) => `Учебная группа: ${group.groupName} (${group.studentCount})`).join(', ')
          : audienceDescriptions.join(', ') || 'Состав не указан',
        listenerStudentCount
      }
    }
  } catch (error) {
    console.error('getSeriesConflictContext error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось загрузить контекст конфликтующего занятия.',
      context: null
    }
  }
}

export type TermDatesResult =
  |
    {
      success: true
      planId: number
      yearStudy: number
      term: number
      course: number | null
      durationWeeks: number | null
      startDate: string
      endDate: string
    }
  |
    {
      success: false
      message: string
    }

function toIsoDate(value: unknown): string | null {
  return isoDateOnly(value)
}

/**
 * Получает даты начала/окончания терма по учебному плану.
 * Запрос напрямую читает длительность и даты из dbo.Graph.
 */
export async function getTermDates(args: {
  planId: number
  yearStudy: number
  term: number
}): Promise<TermDatesResult> {
  try {
    const planId = Number(args.planId)
    const yearStudy = Number(args.yearStudy)
    const term = Number(args.term)

    if (!Number.isFinite(planId) || planId <= 0) {
      return { success: false, message: 'Некорректный PlanID' }
    }
    if (!Number.isFinite(yearStudy) || yearStudy < 1900 || yearStudy > 2200) {
      return { success: false, message: 'Некорректный Year_Study' }
    }
    if (!Number.isFinite(term) || term <= 0 || term > 20) {
      return { success: false, message: 'Некорректный Term' }
    }

    const pool = await getDbPool()
    const req = pool.request()
    req.input('PlanID', sql.Int, planId)
    req.input('Year_Study', sql.Int, yearStudy)
    req.input('Term', sql.Int, term)

    const res = await req.query(await getTermDatesSqlText())
    const row = res.recordset?.[0]
    if (!row) {
      return { success: false, message: 'Запрос к Graph не вернул данных' }
    }

    const startDate = toIsoDate(row.StartDate)
    const endDate = toIsoDate(row.EndDate)
    if (!startDate || !endDate) {
      return { success: false, message: 'Не удалось распарсить даты терма' }
    }

    return {
      success: true,
      planId,
      yearStudy,
      term,
      course: row.Course != null ? Number(row.Course) : null,
      durationWeeks: row.DurationWeeks != null ? Number(row.DurationWeeks) : null,
      startDate,
      endDate
    }
  } catch (error) {
    console.error('[getTermDates] error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

export interface SeriesData {
  facultet: string
  facultetId: number
  timetableId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  audienceIds?: number[]
  subject: string
  subjectOrderId?: number | null
  subjectId?: number  // Добавляем ID предмета
  componentId?: number | null
  lessonType: string
  hours: string
  course: string
  year: string
  semester: string
  weeks: number
  groups: string[]
  groupIds?: Array<number | null>
  auditoriya: string
  prepods: string[]
  prepodIds?: Array<number | null>  // ID преподавателей по тем же индексам, что и prepods
  typeBusiness: number
  formEducId?: number | null
  planLoads?: CommonSeriesPlanLoadInput[]
}

interface SeriesComponentValidation {
  error: string | null
  subjectId: number | null
  subjectOrderId: number | null
}

async function validateSeriesComponentForCreation(seriesData: SeriesData): Promise<SeriesComponentValidation> {
  const componentId = Number(seriesData.componentId)
  if (!Number.isFinite(componentId) || componentId <= 0) {
    return { error: null, subjectId: null, subjectOrderId: null }
  }

  const facultyId = Number(seriesData.facultetId)
  const planId = Number(seriesData.educPlanId)
  if (!Number.isFinite(facultyId) || facultyId <= 0) {
    return {
      error: 'Не удалось проверить компоненту учебного плана: не указан факультет.',
      subjectId: null,
      subjectOrderId: null
    }
  }

  const pool = await getDbPool()
  const result = await pool.request()
    .input('NFirm', sql.Int, facultyId)
    .input('Component_ID', sql.Int, componentId)
    .input('Plan_ID', sql.Int, Number.isFinite(planId) && planId > 0 ? planId : null)
    .query(await getCheckCompTermVariableDisciplineSqlText())
  const row = result.recordset?.[0]
  if (!row) {
    return {
      error: 'Не удалось проверить компоненту учебного плана.',
      subjectId: null,
      subjectOrderId: null
    }
  }

  return {
    error: getPlanLoadCreationError(classifyPlanLoadResolution({
      substitute: row.Substitute == null ? null : Number(row.Substitute),
      specialTreatmentId: row.SpecialTreatmentId == null ? null : Number(row.SpecialTreatmentId),
      subjectOrderSubst: row.SubjectOrderSubst == null ? null : Number(row.SubjectOrderSubst),
      supProperty: row.SupProperty == null ? null : Number(row.SupProperty),
      subjectId: row.SubjectId == null ? null : Number(row.SubjectId)
    })),
    subjectId: row.SubjectId == null ? null : Number(row.SubjectId),
    subjectOrderId: row.SubjectOrderId == null ? null : Number(row.SubjectOrderId)
  }
}

export interface SeriesLesson {
  day: number
  slot: number
  startTime: string
  endTime: string
  auditoriya: string
  prepods: string[]
  weekNumbers: number[]
}

export interface LessonRecord {
  id: string
  rowVersion?: string | null
  date: string
  startTime: string
  endTime: string
  subject: string
  lessonType: string
  prepods: string[]
  auditoriya: string
  roomId?: number | null
  groups: string[]
  audienceIds?: number[]
  comment?: string | null
  lockMask?: number
  isManualOverride?: boolean
  manualOverrideMask?: number
  manualOverrideAt?: string | null
  seriesSlotId?: number | null
  occurrenceNo?: number | null
  plannedDayOfWeek?: number | null
  plannedSlotIndex?: number | null
  isCancelled?: boolean
}

export type SeriesWeekParity = 'all' | 'odd' | 'even'

export interface SeriesWeekPattern {
  startWeek: number
  skipWeeks: number
}

export interface SubjectHoursData {
  lect: number
  sem: number
  lab: number
  pract: number
}

const EMPTY_SUBJECT_HOURS: SubjectHoursData = {
  lect: 0,
  sem: 0,
  lab: 0,
  pract: 0
}

function normalizeCourseLabel(value: string | number | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const numeric = Number.parseInt(raw.replace(/\D/g, ''), 10)
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null
}

function normalizeAcademicYearStart(value: string | number | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const rangeMatch = raw.match(/^(\d{4})\s*-/)
  if (rangeMatch) {
    const year = Number(rangeMatch[1])
    return Number.isFinite(year) ? year : null
  }
  const numeric = Number.parseInt(raw, 10)
  return Number.isFinite(numeric) && numeric > 1900 ? numeric : null
}

function normalizeSemesterLabel(value: string | number | null | undefined): number | null {
  const raw = String(value ?? '').trim().toLowerCase()
  if (!raw) return null
  if (raw === '1' || raw.includes('осен')) return 1
  if (raw === '2' || raw.includes('весен')) return 2
  return null
}

function buildSubjectHours(subject: {
  Lect_Hours?: number | null
  Sem_Hours?: number | null
  Lab_Hours?: number | null
  Pract_Hours?: number | null
} | null | undefined): SubjectHoursData {
  if (!subject) return { ...EMPTY_SUBJECT_HOURS }

  const normalize = (value: unknown): number => {
    const numeric = Number(value)
    return Number.isFinite(numeric) && numeric > 0 ? numeric : 0
  }

  return {
    lect: normalize(subject.Lect_Hours),
    sem: normalize(subject.Sem_Hours),
    lab: normalize(subject.Lab_Hours),
    pract: normalize(subject.Pract_Hours)
  }
}

export async function getSubjectHours(args: {
  facultyId: number
  subjectId?: number | null
  subjectName?: string | null
  course?: string | number | null
  year?: string | number | null
  semester?: string | number | null
  typeBusinessId?: number | null
  formEducId?: number | null
  subPlanId?: number | null
  planId?: number | null
}): Promise<{ success: boolean; hours: SubjectHoursData; subjectId: number | null; studentCount?: number | null; message?: string }> {
  try {
    const facultyId = Number(args.facultyId)
    const courseNumber = normalizeCourseLabel(args.course)
    const yearStudy = normalizeAcademicYearStart(args.year)
    const semester = normalizeSemesterLabel(args.semester)
    const normalizedSubjectId = Number(args.subjectId)
    const subjectName = String(args.subjectName ?? '').trim()
    const typeBusinessId = Number(args.typeBusinessId)

    if (!Number.isFinite(facultyId) || facultyId <= 0) {
      return { success: false, hours: { ...EMPTY_SUBJECT_HOURS }, subjectId: null, message: 'Некорректный факультет' }
    }
    if (!courseNumber || !yearStudy || !semester) {
      return { success: false, hours: { ...EMPTY_SUBJECT_HOURS }, subjectId: Number.isFinite(normalizedSubjectId) ? normalizedSubjectId : null, message: 'Недостаточно параметров для загрузки часов' }
    }

    const yearEnter = yearStudy - courseNumber + 1
    const subjectsResult = await getSubjects(
      facultyId,
      yearEnter,
      yearStudy,
      semester,
      Number.isFinite(typeBusinessId) && typeBusinessId > 0 ? typeBusinessId : 1,
      args.formEducId ?? undefined,
      args.subPlanId ?? undefined,
      args.planId ?? undefined
    )

    if (!subjectsResult.success || !subjectsResult.subjects?.length) {
      return {
        success: false,
        hours: { ...EMPTY_SUBJECT_HOURS },
        subjectId: Number.isFinite(normalizedSubjectId) ? normalizedSubjectId : null,
        message: subjectsResult.error || 'Предметы не найдены'
      }
    }

    const normalizedSubjectName = subjectName.toLowerCase()
    const matchedSubject = subjectsResult.subjects.find((subject) => {
      const subjectId = Number(subject.Subject_ID)
      if (Number.isFinite(normalizedSubjectId) && normalizedSubjectId > 0 && subjectId === normalizedSubjectId) {
        return true
      }

      if (!normalizedSubjectName) return false

      const subjectNames = [subject.Subject_Name, subject.Display_Name]
        .map((value) => String(value ?? '').trim().toLowerCase())
        .filter(Boolean)

      return subjectNames.includes(normalizedSubjectName)
    })

    if (!matchedSubject) {
      return {
        success: false,
        hours: { ...EMPTY_SUBJECT_HOURS },
        subjectId: Number.isFinite(normalizedSubjectId) ? normalizedSubjectId : null,
        message: 'Не удалось найти часы для выбранного предмета'
      }
    }

    return {
      success: true,
      hours: buildSubjectHours(matchedSubject),
      subjectId: Number(matchedSubject.Subject_ID) || (Number.isFinite(normalizedSubjectId) ? normalizedSubjectId : null),
      studentCount: matchedSubject.Student_Count == null ? null : Number(matchedSubject.Student_Count)
    }
  } catch (error) {
    console.error('[getSubjectHours] error:', error)
    return {
      success: false,
      hours: { ...EMPTY_SUBJECT_HOURS },
      subjectId: Number.isFinite(Number(args.subjectId)) ? Number(args.subjectId) : null,
      message: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

export interface SeriesTemplateSlot {
  id?: number | null
  placementMode?: SeriesPlacementMode | null
  timeOverride?: boolean | null
  /** Read capability metadata only; never persisted as placement business data. */
  timeOverridePersisted?: boolean
  day: number
  slot: number
  storageSlotIndex?: number | null
  canonicalPairIndex?: number | null
  paraNumId?: number | null
  paraNum?: number | null
  bellSchemaId?: number | null
  startTime: string
  endTime: string
  academicHours?: number | null
  auditoriya: string
  roomId?: number | null
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
  comment?: string | null
}

export interface SeriesTemplateData {
  weeksCount: number
  startDate?: string | null
  endDate?: string | null
  bellScheduleId?: number | null
  defaultRoomId?: number | null
  defaultRoomName?: string | null
  startWeek?: number | null
  skipWeeks?: number | null
  weekParity?: SeriesWeekParity | null
  slots: SeriesTemplateSlot[]
  groups: string[]
  groupIds?: Array<number | null>
  facultetId?: number | null
  kursNumber?: number | null
}

/**
 * Получить ID типа занятия по названию
 */
function getClassTypeId(lessonType: string): number {
  switch (lessonType) {
    case 'Лекция':
      return 1;
    case 'Семинар':
      return 2;
    case 'Лабораторная работа':
      return 3;
    case 'Практикум':
      return 4;
    case 'Зачет':
      return 5;
    case 'Экзамен':
      return 6;
    default:
      return 1; // По умолчанию лекция
  }
}

function parseKursValue(value: unknown): number {
  if (typeof value === 'number') {
    if (Number.isFinite(value) && value > 0) return Math.trunc(value)
  }
  const raw = String(value ?? '').trim()
  const n = Number.parseInt(raw, 10)
  if (Number.isFinite(n) && n > 0) return n
  const m = raw.match(/\d+/)
  const n2 = m ? Number.parseInt(m[0], 10) : NaN
  return Number.isFinite(n2) && n2 > 0 ? n2 : 1
}

function normalizeTeacherName(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ')
}

function toPrepodName(value: unknown): string {
  const normalized = normalizeTeacherName(value)
  return normalized.length > 150 ? normalized.slice(0, 150) : normalized
}

function uniquePositiveIds(values: Array<number | string | null | undefined>): number[] {
  const seen = new Set<number>()
  const ids: number[] = []

  for (const value of values) {
    const id = parseTeacherId(value)
    if (!id || seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }

  return ids
}

function getWeekdayIndex(date: string): number | null {
  const value = new Date(`${date}T00:00:00`)
  if (Number.isNaN(value.getTime())) return null
  return (value.getDay() + 6) % 7
}

function findTemplateSlotForLesson(
  lesson: LessonRecord,
  templateSlots: SeriesTemplateSlot[] | null | undefined
): SeriesTemplateSlot | null {
  const day = getWeekdayIndex(lesson.date)
  const normalizedAuditoriya = String(lesson.auditoriya ?? '').trim()

  if (lesson.seriesSlotId != null) {
    const identitySlot = (templateSlots ?? []).find((slot) => slot.id === lesson.seriesSlotId)
    if (identitySlot) return identitySlot
  }

  const exactSlot = (templateSlots ?? []).find((slot) => {
    if (day == null || slot.day !== day) return false
    return slot.startTime === lesson.startTime && slot.endTime === lesson.endTime
  })

  if (exactSlot) {
    return exactSlot
  }

  if (!normalizedAuditoriya) {
    return null
  }

  return (templateSlots ?? []).find((slot) => String(slot.auditoriya ?? '').trim() === normalizedAuditoriya) ?? null
}

function resolveRoomIdForLesson(lesson: LessonRecord, templateSlots: SeriesTemplateSlot[] | null | undefined): number {
  const lessonRoomId = lesson.roomId == null ? NaN : Number(lesson.roomId)
  if (Number.isFinite(lessonRoomId) && lessonRoomId > 0) {
    return Math.trunc(lessonRoomId)
  }

  const exactSlot = findTemplateSlotForLesson(lesson, templateSlots)
  const normalizedRoomId = exactSlot?.roomId == null ? NaN : Number(exactSlot.roomId)

  if (Number.isFinite(normalizedRoomId) && normalizedRoomId > 0) {
    return Math.trunc(normalizedRoomId)
  }

  return 1
}

function resolveParaNumForLesson(lesson: LessonRecord, templateSlots: SeriesTemplateSlot[] | null | undefined): number | null {
  const matchedSlot = findTemplateSlotForLesson(lesson, templateSlots)
  return matchedSlot?.paraNum ?? null
}

function parseTeacherId(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : null
  }

  if (typeof value === 'string') {
    const n = Number.parseInt(value, 10)
    return Number.isFinite(n) && n > 0 ? n : null
  }

  return null
}

function parseGroupId(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : null
  }

  if (typeof value === 'string') {
    const n = Number.parseInt(value, 10)
    return Number.isFinite(n) && n > 0 ? n : null
  }

  return null
}

async function resolveSchedFacultetIdByNFirm(transaction: sql.Transaction, nFirm: number | null | undefined): Promise<number | null> {
  const normalized = Number(nFirm)
  if (!Number.isFinite(normalized) || normalized <= 0) return null

  const res = await transaction
    .request()
    .input('nFirm', sql.Int, normalized)
    .query(`
      SELECT TOP 1 id
      FROM msu_sched.dbo.Facultet
      WHERE NFirm = @nFirm
    `)

  const id = Number(res.recordset?.[0]?.id)
  return Number.isFinite(id) && id > 0 ? id : null
}

async function ensureSeriesGroupRef(
  transaction: sql.Transaction,
  args: {
    sourceGroupId: number
    groupName: string
    nFirm?: number | null
    kursNumber?: number | null
  }
): Promise<number> {
  const schedFacultetId = await resolveSchedFacultetIdByNFirm(transaction, args.nFirm ?? null)
  const normalizedKurs = Number.isFinite(Number(args.kursNumber)) && Number(args.kursNumber) > 0
    ? Math.trunc(Number(args.kursNumber))
    : null

  const result = await transaction
    .request()
    .input('gid', sql.Int, args.sourceGroupId)
    .input('Name', sql.NVarChar(120), args.groupName)
    .input('facultet_id', sql.Int, schedFacultetId)
    .input('kurs', sql.Int, normalizedKurs)
    .query(`
      IF COL_LENGTH(N'msu_sched.dbo.[Group]', N'gid') IS NULL
      BEGIN
        THROW 50000, 'Column msu_sched.dbo.[Group].gid is required for group sync', 1;
      END;

      DECLARE @existing_id INT;

      SELECT TOP 1 @existing_id = id
      FROM msu_sched.dbo.[Group]
      WHERE gid = @gid;

      IF @existing_id IS NOT NULL
      BEGIN
        UPDATE msu_sched.dbo.[Group]
        SET [Name] = @Name,
            facultet_id = COALESCE(@facultet_id, facultet_id),
            kurs = COALESCE(@kurs, kurs)
        OUTPUT INSERTED.id AS id
        WHERE id = @existing_id;
      END
      ELSE
      BEGIN
        INSERT INTO msu_sched.dbo.[Group] ([gid], [Name], [facultet_id], [kurs], [potok], [studsCnt], [type_id])
        OUTPUT INSERTED.id AS id
        VALUES (@gid, @Name, @facultet_id, @kurs, 0, 0, 1);
      END
    `)

  const schedGroupId = Number(result.recordset?.[0]?.id)
  if (!Number.isFinite(schedGroupId) || schedGroupId <= 0) {
    throw new Error(`Не удалось синхронизировать группу "${args.groupName}" (gid=${args.sourceGroupId})`)
  }

  return schedGroupId
}

export async function ensureTeacherRefs(
  transaction: sql.Transaction,
  teacherNames: string[] | null | undefined,
  teacherIds: Array<number | string | null> | null | undefined
): Promise<{ teacherNames: string[]; teacherIds: number[]; teacherIdMap: Map<string, number> }> {
  const pairs = (teacherNames ?? [])
    .map((name, index) => ({
      name: toPrepodName(name),
      id: parseTeacherId(teacherIds?.[index])
    }))
    .filter((pair) => pair.name)

  const resolvedTeacherNames: string[] = []
  const resolvedTeacherIds: number[] = []
  const teacherIdMap = new Map<string, number>()
  const cacheByName = new Map<string, number>()
  const seenTeacherIds = new Set<number>()

  for (const pair of pairs) {
    let teacherId = pair.id

    if (!teacherId) {
      teacherId = cacheByName.get(pair.name) ?? null
    }

    if (teacherId) {
      const ensuredTeacherRes = await transaction
        .request()
        .input('id', sql.Int, teacherId)
        .input('Name', sql.NVarChar(150), pair.name)
        .query(`
          DECLARE @existing_id INT;

          SELECT @existing_id = id
          FROM msu_sched.dbo.Prepod WITH (UPDLOCK, HOLDLOCK)
          WHERE id = @id;

          IF @existing_id IS NULL
          BEGIN
            INSERT INTO msu_sched.dbo.Prepod (id, [Name])
            OUTPUT INSERTED.id AS id
            VALUES (@id, @Name);
          END
          ELSE
          BEGIN
            UPDATE msu_sched.dbo.Prepod
            SET [Name] = @Name
            WHERE id = @id
              AND @Name <> N''
              AND ISNULL([Name], N'') <> @Name;

            SELECT @id AS id;
          END
        `)

      const ensuredTeacherId = Number(ensuredTeacherRes.recordset?.[0]?.id)
      if (!Number.isFinite(ensuredTeacherId) || ensuredTeacherId <= 0) {
        throw new Error(`Не удалось синхронизировать преподавателя "${pair.name}" (id=${teacherId})`)
      }
      teacherId = ensuredTeacherId
    }

    if (!teacherId) {
      const existingTeacherRes = await transaction
        .request()
        .input('Name', sql.NVarChar(150), pair.name)
        .query(`
          DECLARE @existing_id INT;

          SELECT TOP (1) @existing_id = id
          FROM msu_sched.dbo.Prepod WITH (UPDLOCK, HOLDLOCK)
          WHERE LOWER(LTRIM(RTRIM([Name]))) = LOWER(@Name)
          ORDER BY id;

          IF @existing_id IS NOT NULL
          BEGIN
            UPDATE msu_sched.dbo.Prepod
            SET [Name] = @Name
            WHERE id = @existing_id
              AND @Name <> N''
              AND ISNULL([Name], N'') <> @Name;
          END

          SELECT @existing_id AS id;
        `)

      const existingTeacherId = Number(existingTeacherRes.recordset?.[0]?.id)
      teacherId = Number.isFinite(existingTeacherId) && existingTeacherId > 0 ? existingTeacherId : null
    }

    if (!teacherId) {
      const insertTeacherRes = await transaction
        .request()
        .input('Name', sql.NVarChar(150), pair.name)
        .query(`
          DECLARE @next_id INT;

          SELECT @next_id = ISNULL(MAX(id), 0) + 1
          FROM msu_sched.dbo.Prepod WITH (UPDLOCK, HOLDLOCK);

          INSERT INTO msu_sched.dbo.Prepod (id, [Name])
          OUTPUT INSERTED.id AS id
          VALUES (@next_id, @Name);
        `)

      const insertedTeacherId = Number(insertTeacherRes.recordset?.[0]?.id)
      if (!Number.isFinite(insertedTeacherId) || insertedTeacherId <= 0) {
        throw new Error(`Не удалось создать преподавателя "${pair.name}"`)
      }
      teacherId = insertedTeacherId
    }

    cacheByName.set(pair.name, teacherId)
    if (!teacherIdMap.has(pair.name)) {
      teacherIdMap.set(pair.name, teacherId)
    }

    if (!seenTeacherIds.has(teacherId)) {
      seenTeacherIds.add(teacherId)
      resolvedTeacherNames.push(pair.name)
      resolvedTeacherIds.push(teacherId)
    }
  }

  return {
    teacherNames: resolvedTeacherNames,
    teacherIds: resolvedTeacherIds,
    teacherIdMap
  }
}

function toDateOnly(value: string | null | undefined): Date | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const date = new Date(`${raw}T00:00:00`)
  return Number.isNaN(date.getTime()) ? null : date
}

function normalizeWeekParity(value: unknown): SeriesWeekParity {
  if (value === 'odd' || value === 'even' || value === 'all') return value

  const numeric = Number(value)
  if (numeric === 1) return 'odd'
  if (numeric === 2) return 'even'
  return 'all'
}

function normalizeStartWeek(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 1) return 1
  return Math.trunc(numeric)
}

function normalizeSkipWeeks(value: unknown): number {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return 0
  return Math.max(0, Math.min(4, Math.trunc(numeric)))
}

function deriveLegacyWeekParityFromPattern(pattern: SeriesWeekPattern, fallbackValue: unknown): SeriesWeekParity {
  if (pattern.skipWeeks === 0) return 'all'
  if (pattern.skipWeeks === 1 && pattern.startWeek === 1) return 'odd'
  if (pattern.skipWeeks === 1 && pattern.startWeek === 2) return 'even'
  return normalizeWeekParity(fallbackValue)
}

function toWeekParityDbValue(value: SeriesWeekParity): number {
  switch (value) {
    case 'odd':
      return 1
    case 'even':
      return 2
    default:
      return 0
  }
}

function normalizeTemplateSlots(slots: SeriesTemplateSlot[] | null | undefined): SeriesTemplateSlot[] {
  const seen = new Set<string>()

  const inferAcademicHours = (slot: SeriesTemplateSlot): number => {
    const savedHours = Number(slot?.academicHours)
    if (Number.isFinite(savedHours) && savedHours > 0) return savedHours
    const [startHour, startMinute] = String(slot?.startTime ?? '').split(':').map(Number)
    const [endHour, endMinute] = String(slot?.endTime ?? '').split(':').map(Number)
    return durationToAcademicHours((endHour * 60 + endMinute) - (startHour * 60 + startMinute)) || 2
  }

  return (slots ?? [])
    .map((slot) => ({
      id: normalizeSeriesSlotIdForSave(slot?.id),
      placementMode: normalizeSeriesPlacementMode(slot?.placementMode),
      timeOverride: typeof slot?.timeOverride === 'boolean' ? slot.timeOverride : null,
      day: Number(slot?.day),
      slot: Number(slot?.slot),
      storageSlotIndex: slot?.storageSlotIndex == null ? null : Number(slot.storageSlotIndex),
      canonicalPairIndex: slot?.canonicalPairIndex == null ? null : Number(slot.canonicalPairIndex),
      paraNumId: slot?.paraNumId == null ? null : Number(slot.paraNumId),
      paraNum: slot?.paraNum == null ? null : Number(slot.paraNum),
      bellSchemaId: slot?.bellSchemaId == null ? null : Number(slot.bellSchemaId),
      startTime: String(slot?.startTime ?? '').slice(0, 5),
      endTime: String(slot?.endTime ?? '').slice(0, 5),
      academicHours: inferAcademicHours(slot),
      auditoriya: String(slot?.auditoriya ?? '').trim(),
      roomId: slot?.roomId == null ? null : Number(slot.roomId),
      startWeek: slot?.startWeek == null ? null : normalizeStartWeek(slot.startWeek),
      endWeek: slot?.endWeek == null ? null : normalizeStartWeek(slot.endWeek),
      skipWeeks: slot?.skipWeeks == null ? null : normalizeSkipWeeks(slot.skipWeeks),
      comment: slot?.comment == null ? null : String(slot.comment).trim()
    }))
    .filter((slot) => {
      if (!Number.isInteger(slot.day) || slot.day < 0 || slot.day > 5) return false
      if (!Number.isInteger(slot.slot) || slot.slot < 0 || slot.slot > 5) return false
      if (!slot.startTime || !slot.endTime) return false
      if (!Number.isFinite(slot.academicHours) || slot.academicHours <= 0) return false

      const key = `${slot.day}|${slot.slot}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export async function enrichTemplateSlotsWithResolvedRooms(
  slots: SeriesTemplateSlot[] | null | undefined,
  facultetId?: number | null
): Promise<SeriesTemplateSlot[]> {
  const normalizedSlots = normalizeTemplateSlots(slots)

  return normalizedSlots.map((slot) => {
    const normalizedRoomId = slot.roomId == null ? NaN : Number(slot.roomId)
    return {
      ...slot,
      roomId: Number.isFinite(normalizedRoomId) && normalizedRoomId > 0 ? Math.trunc(normalizedRoomId) : null
    }
  })
}

export async function syncSeriesTemplate(
  transaction: sql.Transaction,
  args: {
    seriesId: number
    template?: SeriesTemplateData | null
  }
): Promise<void> {
  const template = args.template
  if (!template) return

  const seriesId = Number(args.seriesId)
  const weeksCount = Number.isFinite(template.weeksCount) && template.weeksCount > 0 ? Math.trunc(template.weeksCount) : null
  const startDate = toDateOnly(template.startDate ?? null)
  const endDate = toDateOnly(template.endDate ?? null)
  const bellScheduleId = Number.isFinite(Number(template.bellScheduleId)) && Number(template.bellScheduleId) > 0
    ? Math.trunc(Number(template.bellScheduleId))
    : 1
  const defaultRoomId = Number.isFinite(Number(template.defaultRoomId)) && Number(template.defaultRoomId) > 0
    ? Math.trunc(Number(template.defaultRoomId))
    : null
  const defaultRoomName = String(template.defaultRoomName ?? '').trim() || null
  const weekPattern: SeriesWeekPattern = {
    startWeek: normalizeStartWeek(template.startWeek),
    skipWeeks: normalizeSkipWeeks(template.skipWeeks)
  }
  const weekParity = deriveLegacyWeekParityFromPattern(weekPattern, template.weekParity)
  const slots = await enrichTemplateSlotsWithResolvedRooms(template.slots, template.facultetId ?? null)
  const hasFreeSlots = slots.some((slot) => slot.paraNumId == null && slot.paraNum == null)
  const groups = Array.from(
    new Set(
      (template.groups ?? [])
        .map((group) => String(group ?? '').trim())
        .filter(Boolean)
    )
  )
  const groupIds = (template.groupIds ?? []).map((groupId) => parseGroupId(groupId))

  await transaction
    .request()
    .input('series_id', sql.Int, seriesId)
    .input('weeks_count', sql.Int, weeksCount)
    .input('start_date', sql.Date, startDate)
    .input('end_date', sql.Date, endDate)
    .input('bellSchema_id', sql.Int, bellScheduleId)
    .input('default_room_id', sql.Int, defaultRoomId)
    .input('default_room_name', sql.NVarChar(200), defaultRoomName)
    .input('start_week', sql.Int, weekPattern.startWeek)
    .input('skip_weeks', sql.TinyInt, weekPattern.skipWeeks)
    .input('week_parity', sql.TinyInt, toWeekParityDbValue(weekParity))
    .query(`
      IF COL_LENGTH(N'msu_sched.dbo.Series', N'weeks_count') IS NOT NULL
      BEGIN
        DECLARE @sql NVARCHAR(MAX) = N'
          UPDATE msu_sched.dbo.Series
          SET weeks_count = @weeks_count,
              start_date = @start_date,
              end_date = @end_date,
              bellSchema_id = @bellSchema_id,
              updated_at = SYSUTCDATETIME()'

        IF COL_LENGTH(N'msu_sched.dbo.Series', N'start_week') IS NOT NULL
        BEGIN
          SET @sql += N', start_week = @start_week'
        END

        IF COL_LENGTH(N'msu_sched.dbo.Series', N'skip_weeks') IS NOT NULL
        BEGIN
          SET @sql += N', skip_weeks = @skip_weeks'
        END

        IF COL_LENGTH(N'msu_sched.dbo.Series', N'week_parity') IS NOT NULL
        BEGIN
          SET @sql += N', week_parity = @week_parity'
        END

        IF COL_LENGTH(N'msu_sched.dbo.Series', N'room_id') IS NOT NULL
        BEGIN
          SET @sql += N', room_id = @default_room_id'
        END

        IF COL_LENGTH(N'msu_sched.dbo.Series', N'room_name') IS NOT NULL
        BEGIN
          SET @sql += N', room_name = @default_room_name'
        END

        SET @sql += N' WHERE id = @series_id;'

        EXEC sp_executesql
          @sql,
          N'@series_id INT, @weeks_count INT, @start_date DATE, @end_date DATE, @bellSchema_id INT, @start_week INT, @skip_weeks TINYINT, @week_parity TINYINT, @default_room_id INT, @default_room_name NVARCHAR(200)',
          @series_id = @series_id,
          @weeks_count = @weeks_count,
          @start_date = @start_date,
          @end_date = @end_date,
          @bellSchema_id = @bellSchema_id,
          @start_week = @start_week,
          @skip_weeks = @skip_weeks,
          @week_parity = @week_parity,
          @default_room_id = @default_room_id,
          @default_room_name = @default_room_name;
      END
    `)

  if (hasFreeSlots) {
    await transaction.request().query(`
      IF OBJECT_ID(N'msu_sched.dbo.SeriesSlot', N'U') IS NOT NULL
         AND (
           COLUMNPROPERTY(OBJECT_ID(N'msu_sched.dbo.SeriesSlot'), N'paraNum_id', 'AllowsNull') = 0
           OR COLUMNPROPERTY(OBJECT_ID(N'msu_sched.dbo.Schedule'), N'paraNum', 'AllowsNull') = 0
           OR COLUMNPROPERTY(OBJECT_ID(N'msu_sched.dbo.SeriesSlot'), N'bellSchema_id', 'AllowsNull') = 0
         )
      BEGIN
        RAISERROR(
          N'Для свободных размещений примените sql/make_series_slot_para_nullable.sql и sql/make_series_slot_bell_schema_nullable.sql к базе msu_sched.',
          16,
          1
        );
      END
    `)
  }

  await transaction.request().input('series_id', sql.Int, seriesId).query(`
    IF OBJECT_ID(N'msu_sched.dbo.SeriesSlot', N'U') IS NOT NULL
    BEGIN
      UPDATE msu_sched.dbo.SeriesSlot
      SET is_active = 0,
          updated_at = SYSUTCDATETIME()
      WHERE series_id = @series_id;
    END

    IF OBJECT_ID(N'msu_sched.dbo.x_Series_Group') IS NOT NULL
    BEGIN
      DELETE FROM msu_sched.dbo.x_Series_Group
      WHERE series_id = @series_id;
    END
  `)

  for (const slot of slots) {
    const placementMode = normalizeSeriesPlacementMode(slot.placementMode)
    const timeSemantics = normalizeSeriesSlotWriteTimeSemantics({
      paraNumId: slot.paraNumId,
      paraNum: slot.paraNum,
      timeOverride: slot.timeOverride
    })

    await transaction
      .request()
      .input('series_id', sql.Int, seriesId)
      .input('requested_slot_id', sql.Int, slot.id ?? null)
      .input('placement_mode', sql.VarChar(10), placementMode)
      .input('time_override', sql.Bit, timeSemantics.timeOverride)
      .input('day_of_week', sql.TinyInt, slot.day)
      .input('slot_index', sql.TinyInt, slot.slot)
      .input('paraNum_id', sql.Int, timeSemantics.paraNumId)
      .input('para_num', sql.Int, timeSemantics.paraNum)
      .input('start_time', sql.NVarChar(5), slot.startTime)
      .input('end_time', sql.NVarChar(5), slot.endTime)
      .input('academic_hours', sql.Decimal(8, 2), slot.academicHours)
      .input('room_id', sql.Int, slot.roomId ?? null)
      .input('room_name', sql.NVarChar(200), slot.auditoriya || null)
      .input('bellSchema_id', sql.Int, slot.bellSchemaId ?? null)
      .input('slot_start_week', sql.Int, slot.startWeek ?? weekPattern.startWeek)
      .input('slot_end_week', sql.Int, slot.endWeek ?? weeksCount)
      .input('slot_skip_weeks', sql.TinyInt, slot.skipWeeks ?? weekPattern.skipWeeks)
      .input('slot_comment', sql.NVarChar(500), slot.comment || null)
      .query(`
        IF OBJECT_ID(N'msu_sched.dbo.SeriesSlot', N'U') IS NOT NULL
        BEGIN
          DECLARE @existing_slot_id INT;
          IF @requested_slot_id IS NOT NULL
          BEGIN
            SELECT @existing_slot_id = id
            FROM msu_sched.dbo.SeriesSlot WITH (UPDLOCK, HOLDLOCK)
            WHERE id = @requested_slot_id
              AND series_id = @series_id;

            IF @existing_slot_id IS NULL
            BEGIN
              RAISERROR(
                N'Размещение %d не принадлежит редактируемому занятию или больше не существует.',
                16,
                1,
                @requested_slot_id
              );
              RETURN;
            END
          END

          IF @existing_slot_id IS NOT NULL
          BEGIN
            UPDATE msu_sched.dbo.SeriesSlot
            SET day_of_week = @day_of_week,
                slot_index = @slot_index,
                paraNum_id = @paraNum_id,
                para_num = @para_num,
                start_time = CAST(@start_time AS time(0)),
                end_time = CAST(@end_time AS time(0)),
                academic_hours = @academic_hours,
                room_id = @room_id,
                room_name = @room_name,
                bellSchema_id = @bellSchema_id,
                is_active = 1,
                updated_at = SYSUTCDATETIME()
            WHERE id = @existing_slot_id;

            IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'placement_mode') IS NOT NULL
            BEGIN
              EXEC sp_executesql
                N'UPDATE msu_sched.dbo.SeriesSlot
                  SET placement_mode = @placement_mode
                  WHERE id = @id',
                N'@id INT, @placement_mode VARCHAR(10)',
                @id = @existing_slot_id,
                @placement_mode = @placement_mode;
            END

            IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'time_override') IS NOT NULL
            BEGIN
              EXEC sp_executesql
                N'UPDATE msu_sched.dbo.SeriesSlot
                  SET time_override = @time_override
                  WHERE id = @id',
                N'@id INT, @time_override BIT',
                @id = @existing_slot_id,
                @time_override = @time_override;
            END

            IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'start_week') IS NOT NULL
            BEGIN
              EXEC sp_executesql
                N'UPDATE msu_sched.dbo.SeriesSlot
                  SET start_week=@start_week, end_week=@end_week,
                      skip_weeks=@skip_weeks, [comment]=@comment
                  WHERE id=@id',
                N'@id INT, @start_week INT, @end_week INT, @skip_weeks TINYINT, @comment NVARCHAR(500)',
                @id=@existing_slot_id, @start_week=@slot_start_week,
                @end_week=@slot_end_week, @skip_weeks=@slot_skip_weeks,
                @comment=@slot_comment;
            END
            RETURN;
          END

          DECLARE @columns NVARCHAR(MAX) = N'
            series_id,
            day_of_week,
            slot_index,
            paraNum_id,
            para_num,
            start_time,
            end_time,
            academic_hours,
            room_id,
            room_name,
            bellSchema_id,
            is_active,
            created_at,
            updated_at
          ';
          DECLARE @values NVARCHAR(MAX) = N'
            @series_id,
            @day_of_week,
            @slot_index,
            @paraNum_id,
            @para_num,
            CAST(@start_time AS time(0)),
            CAST(@end_time AS time(0)),
            @academic_hours,
            @room_id,
            @room_name,
            @bellSchema_id,
            1,
            SYSUTCDATETIME(),
            SYSUTCDATETIME()
          ';

          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'start_week') IS NOT NULL
          BEGIN
            SET @columns += N', start_week';
            SET @values += N', @slot_start_week';
          END

          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'end_week') IS NOT NULL
          BEGIN
            SET @columns += N', end_week';
            SET @values += N', @slot_end_week';
          END

          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'skip_weeks') IS NOT NULL
          BEGIN
            SET @columns += N', skip_weeks';
            SET @values += N', @slot_skip_weeks';
          END

          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'comment') IS NOT NULL
          BEGIN
            SET @columns += N', [comment]';
            SET @values += N', @slot_comment';
          END

          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'placement_mode') IS NOT NULL
          BEGIN
            SET @columns += N', placement_mode';
            SET @values += N', @placement_mode';
          END


          IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'time_override') IS NOT NULL
          BEGIN
            SET @columns += N', time_override';
            SET @values += N', @time_override';
          END

          DECLARE @sql NVARCHAR(MAX) = N'INSERT INTO msu_sched.dbo.SeriesSlot (' + @columns + N') VALUES (' + @values + N');';
          EXEC sp_executesql
            @sql,
            N'@series_id INT, @placement_mode VARCHAR(10), @time_override BIT, @day_of_week TINYINT, @slot_index TINYINT, @paraNum_id INT, @para_num INT, @start_time NVARCHAR(5), @end_time NVARCHAR(5), @academic_hours DECIMAL(8,2), @room_id INT, @room_name NVARCHAR(200), @bellSchema_id INT, @slot_start_week INT, @slot_end_week INT, @slot_skip_weeks TINYINT, @slot_comment NVARCHAR(500)',
            @series_id = @series_id,
            @placement_mode = @placement_mode,
            @time_override = @time_override,
            @day_of_week = @day_of_week,
            @slot_index = @slot_index,
            @paraNum_id = @paraNum_id,
            @para_num = @para_num,
            @start_time = @start_time,
            @end_time = @end_time,
            @academic_hours = @academic_hours,
            @room_id = @room_id,
            @room_name = @room_name,
            @bellSchema_id = @bellSchema_id,
            @slot_start_week = @slot_start_week,
            @slot_end_week = @slot_end_week,
            @slot_skip_weeks = @slot_skip_weeks,
            @slot_comment = @slot_comment;
        END
      `)
  }

  for (const [index, groupName] of groups.entries()) {
    const groupId = groupIds[index] ?? null

    if (!groupId) continue

    const schedGroupId = await ensureSeriesGroupRef(transaction, {
      sourceGroupId: groupId,
      groupName,
      nFirm: template.facultetId ?? null,
      kursNumber: template.kursNumber ?? null
    })

    await transaction
      .request()
      .input('series_id', sql.Int, seriesId)
      .input('group_id', sql.Int, schedGroupId)
      .query(`
        IF OBJECT_ID(N'msu_sched.dbo.x_Series_Group') IS NOT NULL
        BEGIN
          INSERT INTO msu_sched.dbo.x_Series_Group (series_id, group_id)
          SELECT @series_id, @group_id
          WHERE NOT EXISTS (
            SELECT 1
            FROM msu_sched.dbo.x_Series_Group x
            WHERE x.series_id = @series_id
              AND x.group_id = @group_id
          );
        END
      `)
  }
}

/**
 * Сохраняет серию занятий в базу данных (таблицы Series и Schedule)
 */
export async function saveSeriesToDatabase(
  seriesData: SeriesData,
  lessons: LessonRecord[],
  template?: SeriesTemplateData
): Promise<{ success: boolean; message: string; seriesId?: number; capacityWarnings?: string[] }> {
  const isUnplacedDraft = isUnplacedSeriesDraft({
    lessonCount: lessons.length,
    templateSlotCount: template?.slots?.length ?? 0
  })
  const diagnosticId = `create-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  const saveStartedAt = Date.now()
  console.info('[series-save] begin', {
    diagnosticId,
    timetableId: Number(seriesData.timetableId) || null,
    educPlanId: Number(seriesData.educPlanId) || null,
    subjectId: Number(seriesData.subjectId) || null,
    componentId: Number(seriesData.componentId) || null,
    planLoadCount: seriesData.planLoads?.length ?? 0,
    audienceIds: uniquePositiveIds(seriesData.audienceIds ?? []),
    lessonCount: lessons.length,
    templateSlotCount: template?.slots?.length ?? 0
  })
  try {
    const timetableId = Number(seriesData.timetableId)
    if (!Number.isInteger(timetableId) || timetableId <= 0) {
      return { success: false, message: 'Не выбрано рабочее расписание для создаваемого занятия.' }
    }
    const actor = await runSeriesSaveStage(
      diagnosticId,
      'authorize.schedule.edit',
      { timetableId },
      () => authorize({
        permission: 'schedule.edit',
        resource: { type: 'timetable', id: timetableId }
      })
    )

    const academicYearStart = Number.parseInt(seriesData.year, 10)
    const courseNumber = parseKursValue(seriesData.course)
    const semesterNumber = seriesData.semester === 'Весенний' ? 2 : 1
    const termDates = await getTermDates({
      planId: Number(seriesData.educPlanId),
      yearStudy: academicYearStart,
      term: (courseNumber - 1) * 2 + semesterNumber
    })
    if (!termDates.success) {
      return { success: false, message: `Не удалось определить учебный период: ${termDates.message}` }
    }
    const startDate = template?.startDate || termDates.startDate
    const endDate = template?.endDate || termDates.endDate
    const calculatedWeeks = calculatePeriodWeeks(startDate, endDate)
    const weeksCount = template?.weeksCount == null ? (calculatedWeeks ?? 0) : Number(template.weeksCount)
    if (!calculatedWeeks || !Number.isInteger(weeksCount) || weeksCount <= 0 || weeksCount !== calculatedWeeks) {
      return { success: false, message: 'Период занятия должен содержать корректные даты и согласованное количество недель.' }
    }
    const outsideSlot = findTemplateSlotOutsidePeriod(template?.slots, weeksCount)
    if (outsideSlot) {
      return {
        success: false,
        message: `Размещение серии №${outsideSlot.index + 1} выходит за новый период: недели ${outsideSlot.startWeek}–${outsideSlot.endWeek}, доступно ${weeksCount}. Сначала измените или удалите это размещение.`
      }
    }
    assertActiveLessonsInsidePeriod(lessons, startDate, endDate)
    const canonicalTemplate = template
      ? { ...template, weeksCount, startDate, endDate }
      : template

    const componentValidation = seriesData.planLoads?.length
      ? { error: null, subjectId: null, subjectOrderId: null }
      : await runSeriesSaveStage(
          diagnosticId,
          'sql.validateSeriesComponentForCreation',
          { componentId: Number(seriesData.componentId) || null },
          () => validateSeriesComponentForCreation(seriesData)
        )
    if (componentValidation.error) {
      return { success: false, message: componentValidation.error }
    }

    const canonicalSubjectId = assertSeriesSubjectConsistency(
      seriesData.subjectId,
      seriesData.planLoads?.length
        ? seriesData.planLoads.map((planLoad) => planLoad.subjectId)
        : componentValidation.subjectId == null
          ? []
          : [componentValidation.subjectId]
    )
    const canonicalSubjectOrderId = Number(seriesData.subjectOrderId)
      || componentValidation.subjectOrderId
      || Number(seriesData.planLoads?.[0]?.codOrderId)
      || null

    const pool = await runSeriesSaveStage(
      diagnosticId,
      'db.getPool',
      {},
      () => getDbPool()
    );
    const bellSchemaIds = [
      ...lessons.map((lesson) => Number((lesson as any).bellSchemaId)),
      ...(canonicalTemplate?.slots ?? []).map((slot) => Number((slot as any).bellSchemaId))
    ].filter((id) => Number.isSafeInteger(id) && id > 0)
    await runSeriesSaveStage(
      diagnosticId,
      'sql.validateBellSchemaFaculties',
      { timetableId, bellSchemaCount: bellSchemaIds.length },
      () => assertBellSchemasBelongToTimetable(timetableId, bellSchemaIds)
    )
    const metadataColumns = await runSeriesSaveStage(
      diagnosticId,
      'sql.getSeriesMetadataColumns',
      {},
      () => getSeriesMetadataColumns()
    );
    
    // Начинаем транзакцию
    const transaction = pool.transaction();
    await runSeriesSaveStage(
      diagnosticId,
      'transaction.begin',
      {},
      () => transaction.begin()
    );

    try {
      let planLoadsForSave = seriesData.planLoads
      if (seriesData.planLoads?.length) {
        planLoadsForSave = await runSeriesSaveStage(
          diagnosticId,
          'sql.resolvePlanLoadAudienceAssignments',
          { planLoadCount: seriesData.planLoads.length },
          () => resolvePlanLoadAudienceAssignments(transaction, {
            timetableId: Number(seriesData.timetableId),
            educPlanId: Number(seriesData.educPlanId),
            planLoads: seriesData.planLoads!,
            diagnosticId
          })
        )
        if (!planLoadsForSave.length) {
          throw new Error('В занятии не осталось ни одной плановой нагрузки.')
        }
        if (!isUnplacedDraft && !hasAssignedPlanLoadComposition(planLoadsForSave)) {
          throw new Error('Выбранный состав не содержит студентов ни одной из плановых нагрузок занятия.')
        }
        const planLoadsValidationError = await runSeriesSaveStage(
          diagnosticId,
          'sql.validatePlanLoadsForScheduling',
          { planLoadCount: planLoadsForSave.length },
          () => validatePlanLoadsForScheduling(transaction, {
            educPlanId: Number(seriesData.educPlanId),
            planLoads: planLoadsForSave!
          })
        )
        if (planLoadsValidationError) throw new Error(planLoadsValidationError)
        const assignmentsValidationError = await runSeriesSaveStage(
          diagnosticId,
          'sql.validatePlanLoadAudienceAssignments',
          { planLoadCount: planLoadsForSave.length },
          () => validatePlanLoadAudienceAssignments(transaction, {
            educPlanId: Number(seriesData.educPlanId),
            planLoads: planLoadsForSave!,
            diagnosticId
          })
        )
        if (assignmentsValidationError) throw new Error(assignmentsValidationError)
        await runSeriesSaveStage(
          diagnosticId,
          'sql.lockSeriesPlanLoadAssignments',
          { planLoadCount: planLoadsForSave.length },
          () => lockSeriesPlanLoadAssignments(transaction, planLoadsForSave!.map((planLoad) => ({
            timetableId: Number(seriesData.timetableId),
            facultyId: planLoad.nfirm,
            educPlanId: Number(seriesData.educPlanId),
            subPlanId: planLoad.subPlanId,
            compTermId: planLoad.compTermId,
            subjectId: planLoad.subjectId,
            classTypeId: planLoad.classTypeId,
            yearEnter: planLoad.yearEnter,
            numTerm: planLoad.numTerm
          })))
        )
      }

      // 1. Сохраняем серию в таблицу Series
      const seriesRequest = transaction.request();
      
      // Извлекаем год из строки "2025-2026" -> 2025
      const educYear = parseInt(seriesData.year.split('-')[0]);
      
      // Определяем ID типа занятия
      const classTypeId = getClassTypeId(seriesData.lessonType);

      const resolvedTeachers = await runSeriesSaveStage(
        diagnosticId,
        'sql.ensureTeacherRefs.series',
        { teacherCount: seriesData.prepods?.length ?? 0 },
        () => ensureTeacherRefs(
          transaction,
          seriesData.prepods,
          seriesData.prepodIds
        )
      )
      const lessonTeacherNames = Array.from(
        new Set(
          lessons
            .flatMap((lesson) => lesson.prepods || [])
            .map((teacherName) => toPrepodName(teacherName))
            .filter(Boolean)
        )
      )
      const resolvedLessonTeachers = await runSeriesSaveStage(
        diagnosticId,
        'sql.ensureTeacherRefs.lessons',
        { teacherCount: lessonTeacherNames.length },
        () => ensureTeacherRefs(
          transaction,
          lessonTeacherNames,
          null
        )
      )
      const teacherIdMap = new Map<string, number>([
        ...resolvedTeachers.teacherIdMap,
        ...resolvedLessonTeachers.teacherIdMap
      ])
      
      // Получаем ID главного преподавателя (берем первого)
      const mainPrepodId = resolvedTeachers.teacherIds[0] ?? null;

      const resolvedSeriesTeacherIds = uniquePositiveIds(resolvedTeachers.teacherIds)

      const prepodIdsJson = JSON.stringify(resolvedSeriesTeacherIds)

      const prepodsJson = JSON.stringify(
        resolvedSeriesTeacherIds
          .map((id, idx) => ({ id, name: resolvedTeachers.teacherNames[idx] ?? null }))
          .filter((p) => Number.isFinite(p.id) && p.id > 0)
      )

      const templatePrepodIds = resolvedSeriesTeacherIds
      const templateWithResolvedRooms = canonicalTemplate
        ? {
            ...canonicalTemplate,
            slots: await enrichTemplateSlotsWithResolvedRooms(canonicalTemplate.slots, canonicalTemplate.facultetId ?? seriesData.facultetId ?? null)
          }
        : undefined

      await ensureScheduleRoomRefs(transaction, [
        templateWithResolvedRooms?.defaultRoomId,
        ...(templateWithResolvedRooms?.slots ?? []).map((slot) => slot.roomId),
        ...lessons.map((lesson) => Number(lesson.roomId))
      ])

      const localSubject = await runSeriesSaveStage(
        diagnosticId,
        'sql.ensureLocalSubjectFromNewStud',
        { subjectId: canonicalSubjectId },
        () => ensureLocalSubjectFromNewStud(transaction, canonicalSubjectId)
      )
      console.info('[series-save] subject identity', {
        diagnosticId,
        'seriesData.subjectId': Number(seriesData.subjectId) || null,
        'planLoads[].subjectId': seriesData.planLoads?.map((planLoad) => planLoad.subjectId) ?? [],
        subjectOrderId: canonicalSubjectOrderId,
        'dbo.Subject.id': localSubject.id
      })
      
      seriesRequest.input('Name', sql.NVarChar(200), `${seriesData.subject} - ${seriesData.lessonType}`);
      // dbo.Type_Business: 1-основное, 2-магистратура, 3-специальное, 6-подготовительное, 7-стажировка
      seriesRequest.input('TypeBusiness', sql.Int, seriesData.typeBusiness);
      const kursNumber = parseKursValue(seriesData.course)
      seriesRequest.input('Kurs', sql.Int, kursNumber);
      seriesRequest.input('Educ_Year', sql.Int, educYear); // 2025
      seriesRequest.input('subject_id', sql.Int, localSubject.id); // Канонический NewStud ID, синхронизированный с dbo.Subject
      seriesRequest.input('prepod_id', sql.Int, mainPrepodId); // ID главного преподавателя серии
      seriesRequest.input('classType_id', sql.Int, classTypeId); // ID типа занятия
      seriesRequest.input('hoursLoad', sql.Int, parseInt(seriesData.hours) || 0);

      seriesRequest.input('prepod_ids_json', sql.NVarChar(sql.MAX), prepodIdsJson)
      seriesRequest.input('prepods_json', sql.NVarChar(sql.MAX), prepodsJson)
      seriesRequest.input('facultet_id', sql.Int, seriesData.facultetId || null)
      
      const seriesResult = await runSeriesSaveStage(
        diagnosticId,
        'sql.SaveSeriesTemplate',
        { subjectId: localSubject.id, classTypeId },
        () => seriesRequest.query(`
          EXEC msu_sched..SaveSeriesTemplate
            @Name = @Name,
            @TypeBusiness = @TypeBusiness,
            @Kurs = @Kurs,
            @Educ_Year = @Educ_Year,
            @subject_id = @subject_id,
            @prepod_id = @prepod_id,
            @classType_id = @classType_id,
            @hoursLoad = @hoursLoad,
            @prepod_ids_json = @prepod_ids_json,
              @prepods_json = @prepods_json,
              @facultet_id = @facultet_id
        `)
      );

      const seriesId = seriesResult.recordset[0].series_id;
      console.log('Серия создана с ID:', seriesId);

      const timetableId = seriesData.timetableId == null ? null : Number(seriesData.timetableId)
      const educPlanId = seriesData.educPlanId == null ? null : Number(seriesData.educPlanId)
      const subPlanId = seriesData.subPlanId == null ? null : Number(seriesData.subPlanId)
      const seriesMetaReq = transaction.request()
      const seriesAssignments: string[] = []

      seriesMetaReq.input('series_id', sql.Int, seriesId)

      if (timetableId != null && Number.isFinite(timetableId) && timetableId > 0) {
        seriesMetaReq.input('timetable_id', sql.Int, timetableId)
        seriesAssignments.push('timetable_id = @timetable_id')
      }

      if (educPlanId != null && Number.isFinite(educPlanId) && educPlanId > 0) {
        seriesMetaReq.input('educplan_id', sql.Int, educPlanId)
        seriesAssignments.push('educplan_id = @educplan_id')
      }

      if (metadataColumns.subPlanId && subPlanId != null && Number.isFinite(subPlanId) && subPlanId > 0) {
        seriesMetaReq.input('subplan_id', sql.Int, subPlanId)
        seriesAssignments.push('subplan_id = @subplan_id')
      }

      if (metadataColumns.kurs) {
        seriesMetaReq.input('kurs', sql.Int, kursNumber)
        seriesAssignments.push('kurs = @kurs')
      }

      if (metadataColumns.typeBusinessId) {
        seriesMetaReq.input('type_business_id', sql.Int, seriesData.typeBusiness)
        seriesAssignments.push('type_business_id = @type_business_id')
      }

      if (metadataColumns.formEducId) {
        seriesMetaReq.input('form_educ_id', sql.Int, seriesData.formEducId ?? null)
        seriesAssignments.push('form_educ_id = @form_educ_id')
      }

      if (metadataColumns.educYearStart) {
        seriesMetaReq.input('educ_year_start', sql.Int, educYear)
        seriesAssignments.push('educ_year_start = @educ_year_start')
      }

      if (seriesAssignments.length) {
        await runSeriesSaveStage(
          diagnosticId,
          'sql.updateSeriesMetadata',
          { seriesId, columns: seriesAssignments },
          () => seriesMetaReq.query(`
            UPDATE msu_sched.dbo.Series
            SET ${seriesAssignments.join(', ')}
            WHERE id = @series_id
          `)
        )
      }

      await runSeriesSaveStage(
        diagnosticId,
        'sql.syncSeriesTemplate',
        { seriesId, slotCount: templateWithResolvedRooms?.slots?.length ?? 0 },
        () => syncSeriesTemplate(transaction, {
          seriesId,
          template: templateWithResolvedRooms
        })
      )

      const componentId = Number(seriesData.componentId)
      if (planLoadsForSave?.length) {
        for (const [planLoadIndex, planLoad] of planLoadsForSave.entries()) {
          await runSeriesSaveStage(
            diagnosticId,
            'sql.upsertSeriesPlanLoadLink',
            {
              seriesId,
              planLoadIndex,
              compTermId: planLoad.compTermId,
              subPlanId: planLoad.subPlanId,
              audienceId: planLoad.audienceId ?? null
            },
            () => upsertSeriesPlanLoadLink(transaction, {
              seriesId,
              timetableId: Number(timetableId),
              facultyId: planLoad.nfirm,
              educPlanId: Number(educPlanId),
              subPlanId: planLoad.subPlanId,
              compTermId: planLoad.compTermId,
              subjectId: planLoad.subjectId,
              classTypeId: planLoad.classTypeId,
              yearEnter: planLoad.yearEnter,
              numTerm: planLoad.numTerm,
              hoursPerWeek: planLoad.hoursPerWeek,
              weeksCount: planLoad.weeksCount,
              audienceId: planLoad.audienceId
            })
          )
        }
        const audienceIdsForSync = uniquePositiveIds([
          ...(seriesData.audienceIds ?? []),
          ...(seriesData.planLoads?.flatMap((planLoad) => planLoad.sourceAudienceIds ?? []) ?? [])
        ])
        await runSeriesSaveStage(
          diagnosticId,
          'sql.syncSeriesAudiences.planLoads',
          { seriesId, audienceIds: audienceIdsForSync },
          () => syncSeriesAudiences(transaction, {
            seriesId,
            audienceIds: audienceIdsForSync
          })
        )
      } else if (
        Number.isFinite(componentId) && componentId > 0
        && Number.isFinite(Number(educPlanId)) && Number(educPlanId) > 0
        && Number.isFinite(Number(subPlanId)) && Number(subPlanId) > 0
        && Number.isFinite(Number(seriesData.subjectId)) && Number(seriesData.subjectId) > 0
      ) {
        const semesterNumber = /вес|spring|2/i.test(String(seriesData.semester)) ? 2 : 1
        await runSeriesSaveStage(
          diagnosticId,
          'sql.upsertSeriesPlanLoadLink.fallback',
          { seriesId, compTermId: componentId, subPlanId: Number(subPlanId) },
          () => upsertSeriesPlanLoadLink(transaction, {
            seriesId,
            timetableId: Number(timetableId),
            facultyId: seriesData.facultetId,
            educPlanId: Number(educPlanId),
            subPlanId: Number(subPlanId),
            compTermId: componentId,
            subjectId: Number(seriesData.subjectId),
            classTypeId,
            yearEnter: educYear - kursNumber + 1,
            numTerm: (kursNumber - 1) * 2 + semesterNumber,
            hoursPerWeek: Number(seriesData.hours),
            weeksCount: Number(seriesData.weeks),
            audienceId: seriesData.audienceIds?.[0] ?? null
          })
        )
      }

      if (!planLoadsForSave?.length) {
        await runSeriesSaveStage(
          diagnosticId,
          'sql.syncSeriesAudiences.direct',
          { seriesId, audienceIds: uniquePositiveIds(seriesData.audienceIds ?? []) },
          () => syncSeriesAudiences(transaction, {
            seriesId,
            audienceIds: seriesData.audienceIds ?? [],
            fallbackGroups: (seriesData.groups ?? []).map((groupName, index) => ({
              facultyId: seriesData.facultetId,
              groupId: Number(seriesData.groupIds?.[index] ?? 0),
              groupName
            })).filter((group) => Number.isFinite(group.groupId) && group.groupId > 0 && group.groupName)
          })
        )
      }

      const capacityWarnings = new Set<string>()
      // 2. Сохраняем занятия в таблицу Schedule (связанную с Series через series_id)
      for (let i = 0; i < lessons.length; i++) {
        const lesson = lessons[i];
        
        // Определяем ID преподавателя для этого занятия
        let lessonPrepodId = mainPrepodId; // По умолчанию главный преподаватель серии
        if (lesson.prepods.length > 0) {
          const mappedTeacherId = teacherIdMap.get(normalizeTeacherName(lesson.prepods[0]))
          if (mappedTeacherId) {
            lessonPrepodId = mappedTeacherId;
          }
        }
        
        const lessonTeacherIds = uniquePositiveIds(
          (lesson.prepods || []).map((teacherName) => teacherIdMap.get(normalizeTeacherName(teacherName)))
        )
        const effectiveLessonTeacherIds = lessonTeacherIds.length ? lessonTeacherIds : templatePrepodIds
        lessonPrepodId = effectiveLessonTeacherIds[0] ?? mainPrepodId

        const resolvedRoomId = resolveRoomIdForLesson(lesson, templateWithResolvedRooms?.slots)
        const resolvedParaNum = resolveParaNumForLesson(lesson, templateWithResolvedRooms?.slots)

        const scheduleReq = transaction.request();
        scheduleReq.input('series_id', sql.Int, seriesId);
        scheduleReq.input('prepod_id', sql.Int, lessonPrepodId);
        scheduleReq.input('classType_id', sql.Int, classTypeId); // Используем тот же тип занятия
        scheduleReq.input('room_id', sql.Int, resolvedRoomId);
        scheduleReq.input('room_name', sql.NVarChar(200), lesson.auditoriya || null);
        scheduleReq.input('paraNum', sql.Int, resolvedParaNum);
        scheduleReq.input('startDt', sql.DateTime, new Date(`${lesson.date}T${lesson.startTime}`));
        scheduleReq.input('endDt', sql.DateTime, new Date(`${lesson.date}T${lesson.endTime}`));
        scheduleReq.input('comment', sql.NVarChar(1000), String(lesson.comment ?? '').trim() || null);
        scheduleReq.input('lock_mask', sql.Int, Math.max(0, Math.trunc(Number(lesson.lockMask) || 0)));
        scheduleReq.input('series_slot_id', sql.Int, lesson.seriesSlotId ?? null);
        scheduleReq.input('occurrence_no', sql.Int, lesson.occurrenceNo ?? null);
        scheduleReq.input('planned_day', sql.Int, lesson.plannedDayOfWeek ?? null);
        scheduleReq.input('planned_slot', sql.Int, lesson.plannedSlotIndex ?? null);
        scheduleReq.input('is_cancelled', sql.Bit, Boolean(lesson.isCancelled));

        const scheduleInsert = await runSeriesSaveStage(
          diagnosticId,
          'sql.insertSchedule',
          {
            seriesId,
            lessonIndex: i,
            lessonDate: lesson.date,
            startTime: lesson.startTime,
            endTime: lesson.endTime,
            roomId: resolvedRoomId
          },
          () => scheduleReq.query(`
            IF @series_slot_id IS NULL
               AND @planned_day IS NOT NULL
               AND @planned_slot IS NOT NULL
            BEGIN
              SELECT @series_slot_id = id
              FROM msu_sched.dbo.SeriesSlot
              WHERE series_id = @series_id
                AND day_of_week = @planned_day
                AND slot_index = @planned_slot;
            END;

            INSERT INTO msu_sched.dbo.Schedule (
              series_id, prepod_id, classType_id, room_id, room_name, paraNum,
              startDt, endDt, series_slot_id, occurrence_no, is_cancelled,
              [comment], lock_mask, updated_at
            )
            OUTPUT INSERTED.id AS schedule_id
            VALUES (
              @series_id, @prepod_id, @classType_id, @room_id, @room_name, @paraNum,
              @startDt, @endDt, @series_slot_id, @occurrence_no, @is_cancelled,
              @comment, @lock_mask, SYSUTCDATETIME()
            )
          `)
        );

        const scheduleId: number | null = scheduleInsert.recordset?.[0]?.schedule_id ?? null

        // Для каждого занятия привязываем всех преподавателей из шаблона
        if (scheduleId && effectiveLessonTeacherIds.length) {
          const valuesSql = effectiveLessonTeacherIds.map((id) => `(${id})`).join(',')
          const linkPrepodsReq = transaction.request()
          linkPrepodsReq.input('schedule_id', sql.Int, scheduleId)

          await runSeriesSaveStage(
            diagnosticId,
            'sql.linkScheduleTeachers',
            { seriesId, scheduleId, lessonIndex: i, teacherIds: effectiveLessonTeacherIds },
            () => linkPrepodsReq.query(`
              IF OBJECT_ID(N'msu_sched.dbo.x_Schedule_Prepod', N'U') IS NOT NULL
              BEGIN
                INSERT INTO msu_sched.dbo.x_Schedule_Prepod (schedule_id, prepod_id)
                SELECT DISTINCT @schedule_id, v.prepod_id
                FROM (VALUES ${valuesSql}) AS v(prepod_id)
                WHERE NOT EXISTS (
                  SELECT 1
                  FROM msu_sched.dbo.x_Schedule_Prepod x
                  WHERE x.schedule_id = @schedule_id
                    AND x.prepod_id = v.prepod_id
                );
              END
            `)
          )
        }

        const effectiveAudienceIds = uniquePositiveIds(
          lesson.audienceIds != null ? lesson.audienceIds : (seriesData.audienceIds ?? [])
        )
        if (scheduleId && effectiveAudienceIds.length) {
          const audienceValuesSql = effectiveAudienceIds.map((id) => `(${id})`).join(',')
          await runSeriesSaveStage(
            diagnosticId,
            'sql.linkScheduleAudiences',
            { seriesId, scheduleId, lessonIndex: i, audienceIds: effectiveAudienceIds },
            () => transaction.request()
              .input('schedule_id', sql.Int, scheduleId)
              .query(`
                INSERT INTO msu_sched.dbo.x_Schedule_Audience (
                  schedule_id,
                  audience_id,
                  role_type,
                  is_inherited
                )
                SELECT DISTINCT @schedule_id, v.audience_id, N'participant', 1
                FROM (VALUES ${audienceValuesSql}) AS v(audience_id);
              `)
          )
        }

        if (scheduleId) {
          const placementCheck = await runSeriesSaveStage(
            diagnosticId,
            'sql.checkPlacement',
            {
              seriesId,
              scheduleId,
              lessonIndex: i,
              lessonDate: lesson.date,
              startTime: lesson.startTime,
              roomId: resolvedRoomId,
              teacherIds: effectiveLessonTeacherIds,
              audienceIds: effectiveAudienceIds
            },
            () => checkPlacement({
              scheduleId,
              seriesId,
              timetableId: seriesData.timetableId,
              startDt: new Date(`${lesson.date}T${lesson.startTime}`),
              endDt: new Date(`${lesson.date}T${lesson.endTime}`),
              roomId: resolvedRoomId,
              roomName: lesson.auditoriya,
              teacherIds: effectiveLessonTeacherIds,
              audienceIds: effectiveAudienceIds,
              facultyId: seriesData.facultetId
            }, transaction)
          )

          collectRoomCapacityWarnings(capacityWarnings, placementCheck)
          if (!placementCheck.allowed) {
            throw new Error(placementCheck.violations
              .filter((violation) => violation.severity === 'hard')
              .map((violation) => violation.message)
              .join('\n'))
          }
        }
      }

      // Подтверждаем транзакцию
      const afterJson = await runSeriesSaveStage(
        diagnosticId,
        'sql.getSeriesAuditSnapshot',
        { seriesId },
        () => getSeriesAuditSnapshot(transaction, seriesId)
      )
      await runSeriesSaveStage(
        diagnosticId,
        'sql.appendScheduleAuditEvent',
        { seriesId },
        () => appendScheduleAuditEvent(transaction, {
          actor,
          timetableId,
          entityType: 'Series',
          entityId: seriesId,
          operation: 'CREATE',
          reason: lessons.length
            ? 'Создание занятия и его проведений'
            : 'Создание занятия без размещения',
          beforeJson: null,
          afterJson
        })
      )

      await runSeriesSaveStage(
        diagnosticId,
        'transaction.commit',
        { seriesId },
        () => transaction.commit()
      );

      console.info('[series-save] success', {
        diagnosticId,
        seriesId,
        elapsedMs: Date.now() - saveStartedAt,
        lessonCount: lessons.length
      })

      return {
        success: true,
        message: lessons.length
          ? `Занятие "${seriesData.subject} - ${seriesData.lessonType}" успешно сохранено с ID ${seriesId}. Создано ${lessons.length} проведений.`
          : `Занятие "${seriesData.subject} - ${seriesData.lessonType}" успешно сохранено с ID ${seriesId} без размещения.`,
        seriesId: seriesId,
        capacityWarnings: [...capacityWarnings]
      };

    } catch (error) {
      // Откатываем транзакцию при ошибке
      await runSeriesSaveStage(
        diagnosticId,
        'transaction.rollback',
        {},
        () => transaction.rollback()
      );
      throw error;
    }

  } catch (error) {
    console.error('[series-save] failed', {
      diagnosticId,
      elapsedMs: Date.now() - saveStartedAt,
      errorName: error instanceof Error ? error.name : null,
      errorMessage: error instanceof Error ? error.message : String(error)
    });
    return {
      success: false,
      message: `Ошибка сохранения занятия: ${error instanceof Error ? error.message : 'Неизвестная ошибка'}`
    };
  }
}

export async function saveScheduleTemplate(scheduleData: SeriesData, selectedSlots: any[]) {
  try {
    // Имитация сохранения в базу данных
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    console.log('Сохранение шаблона расписания:', {
      scheduleData,
      selectedSlots
    })
    
    return { success: true, message: 'Шаблон расписания успешно сохранен' }
  } catch (error) {
    console.error('Ошибка сохранения шаблона:', error)
    return { success: false, message: 'Ошибка при сохранении шаблона расписания' }
  }
}

export async function createScheduleSeries(
  scheduleData: SeriesData,
  seriesLessons: SeriesLesson[]
) {
  try {
    // Имитация создания серий в базе данных
    await new Promise(resolve => setTimeout(resolve, 1500))
    
    console.log('Создание серий занятий:', {
      scheduleData,
      seriesLessons,
      totalSeries: seriesLessons.length
    })
    
    // В реальном приложении здесь была бы работа с базой данных
    // Например, вставка данных в таблицу Timetable
    
    return { 
      success: true, 
      message: `Успешно создано ${seriesLessons.length} занятий`,
      seriesCount: seriesLessons.length
    }
  } catch (error) {
    console.error('Ошибка создания серий:', error)
    return { success: false, message: 'Ошибка при создании занятий' }
  }
}

export async function validateScheduleData(scheduleData: SeriesData) {
  'use server'
  
  const errors: string[] = []
  
  if (!scheduleData.subject.trim()) {
    errors.push('Не выбран предмет')
  }
  
  if (!scheduleData.lessonType.trim()) {
    errors.push('Не выбран тип занятия')
  }
  
  if (!scheduleData.hours.trim() || parseInt(scheduleData.hours) <= 0) {
    errors.push('Неверно указано количество часов')
  }
  
  return {
    isValid: errors.length === 0,
    errors
  }
}
