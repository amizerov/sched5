'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import sql from 'mssql'

import { authorize } from '@/lib/auth/authorization'
import { getDbPool, getMsuSchedDbPool } from '@/lib/db'
import {
  appendScheduleAuditEvent,
  getSeriesAuditSnapshot
} from '@/lib/schedule-audit'
import {
  buildScheduleBoardUnassignedItems,
  type ScheduleBoardUnassignedItem
} from '@/lib/schedule-board-unassigned'
import {
  buildScheduleBoardUnassignedOccurrences,
  type ScheduleBoardUnassignedOccurrence
} from '@/lib/schedule-board-unassigned-placement'
import { isoDateOnly } from '@/lib/date-only'
import { scheduleBoardEventKey, scheduleBoardStudyGroupKey } from '@/lib/schedule-board-view'
import {
  formatBoardTimeAlternative,
  nearestBoardTimeTargets,
  normalizeBoardAlternativeSlots,
  rankBoardRoomCandidates,
  type BoardAlternativeTarget
} from '@/lib/schedule-board-alternatives'
import { checkPlacement } from '@/lib/schedule-placement-db'
import { ensureScheduleRoomRefs } from '@/lib/schedule-room-refs'
import {
  collectRoomCapacityWarnings,
  type PlacementCheck,
  type PlacementViolation
} from '@/lib/schedule-placement'
import { getRoomOptions, type RoomOption } from '@/lib/rooms'
import {
  parseRowVersionFailure,
  requireExpectedRowVersion,
  ROW_VERSION_CONFLICT,
  rowVersionToHex,
  throwRowVersionConflict
} from '@/lib/row-version'
import type {
  ScheduleBoardAudience,
  ScheduleBoardAudienceContext,
  ScheduleBoardBellSchema,
  ScheduleBoardData,
  ScheduleBoardEvent,
  ScheduleBoardFilters,
  ScheduleBoardMoveAlternative,
  ScheduleBoardMovePreview,
  ScheduleBoardScheduleRef,
  ScheduleBoardPeriod,
  ScheduleBoardTimeSlot,
  ScheduleBoardView
} from './types'

let fetchScheduleBoardSql: Promise<string> | null = null
const fetchScheduleBoardSqlPath = path.join(process.cwd(), 'sql', 'fetch_schedule_board.sql')
let fetchScheduleBoardAudienceContextsSql: Promise<string> | null = null
const fetchScheduleBoardAudienceContextsSqlPath = path.join(process.cwd(), 'sql', 'fetch_schedule_board_audience_contexts.sql')
let fetchScheduleBoardUnplacedSeriesSql: Promise<string> | null = null
const fetchScheduleBoardUnplacedSeriesSqlPath = path.join(process.cwd(), 'sql', 'fetch_schedule_board_unplaced_series.sql')
let fetchScheduleBoardUnplacedSeriesContextSql: Promise<string> | null = null
const fetchScheduleBoardUnplacedSeriesContextSqlPath = path.join(process.cwd(), 'sql', 'fetch_schedule_board_unplaced_series_context.sql')
let placeScheduleBoardUnplacedSeriesSql: Promise<string> | null = null
const placeScheduleBoardUnplacedSeriesSqlPath = path.join(process.cwd(), 'sql', 'place_schedule_board_unplaced_series.sql')
let previewScheduleBoardMoveSql: Promise<string> | null = null
const previewScheduleBoardMoveSqlPath = path.join(process.cwd(), 'sql', 'preview_schedule_board_move.sql')

function getFetchScheduleBoardSql(): Promise<string> {
  // Turbopack сохраняет состояние server-модуля между hot reload. В development
  // SQL перечитываем, иначе после правки файла продолжает выполняться старый batch.
  if (process.env.NODE_ENV === 'development') {
    return readFile(fetchScheduleBoardSqlPath, 'utf8')
  }

  if (!fetchScheduleBoardSql) {
    fetchScheduleBoardSql = readFile(fetchScheduleBoardSqlPath, 'utf8')
  }
  return fetchScheduleBoardSql
}

async function getPreviewScheduleBoardMoveSql(): Promise<string> {
  const sqlFile = process.env.NODE_ENV === 'development'
    ? await readFile(previewScheduleBoardMoveSqlPath, 'utf8')
    : await (previewScheduleBoardMoveSql ??= readFile(previewScheduleBoardMoveSqlPath, 'utf8'))
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(previewScheduleBoardMoveSqlPath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

async function getFetchScheduleBoardUnplacedSeriesSql(): Promise<string> {
  const sqlFile = process.env.NODE_ENV === 'development'
    ? await readFile(fetchScheduleBoardUnplacedSeriesSqlPath, 'utf8')
    : await (fetchScheduleBoardUnplacedSeriesSql ??= readFile(fetchScheduleBoardUnplacedSeriesSqlPath, 'utf8'))
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(fetchScheduleBoardUnplacedSeriesSqlPath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

async function getFetchScheduleBoardAudienceContextsSql(): Promise<string> {
  if (!fetchScheduleBoardAudienceContextsSql) {
    fetchScheduleBoardAudienceContextsSql = readFile(fetchScheduleBoardAudienceContextsSqlPath, 'utf8')
  }
  return getMarkedSql(
    fetchScheduleBoardAudienceContextsSqlPath,
    fetchScheduleBoardAudienceContextsSql
  )
}

async function getMarkedSql(
  filePath: string,
  productionCache: Promise<string> | null
): Promise<string> {
  const sqlFile = process.env.NODE_ENV === 'development'
    ? await readFile(filePath, 'utf8')
    : await (productionCache ?? readFile(filePath, 'utf8'))
  const queryMarker = '-- APP_QUERY_BEGIN'
  const markerIndex = sqlFile.indexOf(queryMarker)
  if (markerIndex < 0) {
    throw new Error(`В ${path.basename(filePath)} отсутствует маркер ${queryMarker}`)
  }
  return sqlFile.slice(markerIndex + queryMarker.length).trim()
}

async function getFetchScheduleBoardUnplacedSeriesContextSql(): Promise<string> {
  if (!fetchScheduleBoardUnplacedSeriesContextSql) {
    fetchScheduleBoardUnplacedSeriesContextSql = readFile(fetchScheduleBoardUnplacedSeriesContextSqlPath, 'utf8')
  }
  return getMarkedSql(
    fetchScheduleBoardUnplacedSeriesContextSqlPath,
    fetchScheduleBoardUnplacedSeriesContextSql
  )
}

async function getPlaceScheduleBoardUnplacedSeriesSql(): Promise<string> {
  if (!placeScheduleBoardUnplacedSeriesSql) {
    placeScheduleBoardUnplacedSeriesSql = readFile(placeScheduleBoardUnplacedSeriesSqlPath, 'utf8')
  }
  return getMarkedSql(
    placeScheduleBoardUnplacedSeriesSqlPath,
    placeScheduleBoardUnplacedSeriesSql
  )
}

function classTypeLabel(classTypeId: number | null): string {
  switch (classTypeId) {
    case 1: return 'Лекция'
    case 2: return 'Семинар'
    case 3: return 'Лабораторная работа'
    case 4: return 'Практикум'
    case 5: return 'Зачёт'
    case 6: return 'Экзамен'
    default: return 'Занятие'
  }
}

function subjectFromSeriesName(seriesName: string, lessonType: string): string {
  const name = seriesName.trim()
  const suffix = ` - ${lessonType}`
  return name.endsWith(suffix) ? name.slice(0, -suffix.length).trim() : name
}

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function semesterValue(value: unknown): 1 | 2 | null {
  const parsed = Number(value)
  return parsed === 1 || parsed === 2 ? parsed : null
}

function isoDateValue(value: unknown): string | null {
  return isoDateOnly(value)
}

function parseScheduleRefs(value: unknown): ScheduleBoardScheduleRef[] {
  return Array.from(new Map(
    String(value ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .flatMap((item) => {
        const [rawId, rawRowVersion, rawDate] = item.split('|')
        const id = positiveInteger(rawId)
        const rowVersion = rowVersionToHex(rawRowVersion)
        const lessonDate = String(rawDate ?? '').trim()
        return id && rowVersion && /^\d{4}-\d{2}-\d{2}$/.test(lessonDate)
          ? [[id, { id, rowVersion, lessonDate }]]
          : []
      })
  ).values())
}

type UnassignedLoadResult = {
  items: ScheduleBoardUnassignedItem[]
  contextAvailable: boolean
  error: string | null
}

async function loadUnassignedItems(
  facultyId: number,
  timetableId: number
): Promise<UnassignedLoadResult> {
  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('faculty_id', sql.Int, facultyId)
      .input('timetable_id', sql.Int, timetableId)
      .query(await getFetchScheduleBoardUnplacedSeriesSql())
    return {
      items: buildScheduleBoardUnassignedItems(result.recordset as Array<Record<string, unknown>>),
      contextAvailable: true,
      error: null
    }
  } catch (error) {
    console.error('[loadScheduleBoard] Failed to load unplaced series', error)
    return {
      items: [],
      contextAvailable: true,
      error: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

async function loadAudienceContexts(
  facultyId: number,
  timetableId: number
): Promise<ScheduleBoardAudienceContext[]> {
  const pool = await getDbPool()
  const result = await pool.request()
    .input('faculty_nfirm', sql.Int, facultyId)
    .input('timetable_id', sql.Int, timetableId)
    .query(await getFetchScheduleBoardAudienceContextsSql())

  return (result.recordset as Array<Record<string, unknown>>).flatMap((row) => {
    const audienceId = positiveInteger(row.audience_id)
    if (!audienceId) return []
    return [{
      audienceId,
      educationLevelId: positiveInteger(row.education_level_id),
      educationLevelName: String(row.education_level_name ?? '').trim() || null,
      educationFormId: positiveInteger(row.education_form_id),
      educationFormName: String(row.education_form_name ?? '').trim() || null,
      courseNo: positiveInteger(row.course_no),
      educPlanId: positiveInteger(row.educ_plan_id),
      educPlanName: String(row.educ_plan_name ?? '').trim() || null
    }]
  })
}

export async function loadScheduleBoard(filters: ScheduleBoardFilters): Promise<ScheduleBoardData> {
  const facultyId = positiveInteger(filters.facultyId)
  if (!facultyId) throw new Error('Для загрузки сетки расписания необходимо выбрать факультет')
  const timetableId = positiveInteger(filters.timetableId)
  if (!timetableId) throw new Error('Для загрузки сетки расписания необходимо выбрать расписание')

  const week = filters.week == null ? null : positiveInteger(filters.week)
  const bellSchemaId = filters.bellSchemaId == null ? null : positiveInteger(filters.bellSchemaId)
  const semester = semesterValue(filters.semester)
  const academicYear = String(filters.academicYear ?? '').trim() || null
  const startedAt = performance.now()

  const pool = await getMsuSchedDbPool()
  const request = pool.request()
    .input('faculty_id', sql.Int, facultyId)
    .input('timetable_id', sql.Int, timetableId)
    .input('academic_year', sql.NVarChar(20), academicYear)
    .input('semester', sql.Int, semester)
    .input('week', sql.Int, week)
    .input('bell_schema_id', sql.Int, bellSchemaId)

  const [query, unassigned, audienceContexts] = await Promise.all([
    request.query(await getFetchScheduleBoardSql()),
    loadUnassignedItems(facultyId, timetableId),
    loadAudienceContexts(facultyId, timetableId)
  ])
  const recordsets: Array<Array<Record<string, unknown>>> = Array.isArray(query.recordsets)
    ? query.recordsets as Array<Array<Record<string, unknown>>>
    : []
  const selectionRow = recordsets[0]?.[0] as Record<string, unknown> | undefined
  const bellSchemaRows = recordsets[1] ?? []
  const periodRows = recordsets[2] ?? []
  const timeRows = recordsets[3] ?? []
  const eventRows = recordsets[4] ?? []

  const bellSchemas: ScheduleBoardBellSchema[] = bellSchemaRows.flatMap((row: any) => {
    const id = positiveInteger(row.id)
    if (!id) return []
    return [{
      id,
      name: String(row.name ?? '').trim() || `Схема #${id}`,
      description: String(row.description ?? '').trim() || null,
      isDefault: Boolean(row.is_default)
    }]
  })

  const periods: ScheduleBoardPeriod[] = periodRows.flatMap((row: any) => {
    const rowSemester = semesterValue(row.semester)
    const rowYear = String(row.academic_year ?? '').trim()
    return rowSemester && rowYear ? [{ academicYear: rowYear, semester: rowSemester }] : []
  })

  const timeSlots: ScheduleBoardTimeSlot[] = timeRows.flatMap((row: any) => {
    const pairNumber = positiveInteger(row.pair_number)
    if (!pairNumber) return []
    return [{
      pairNumber,
      startTime: String(row.start_time ?? '').trim(),
      endTime: String(row.end_time ?? '').trim()
    }]
  })

  const audienceMap = new Map<number, ScheduleBoardAudience>()
  const studyGroupMap = new Map<string, ScheduleBoardData['studyGroups'][number]>()
  const eventMap = new Map<string, {
    event: ScheduleBoardEvent
    audienceIds: Set<number>
    teacherIds: Set<number>
    scheduleRefsById: Map<number, ScheduleBoardScheduleRef>
  }>()

  for (const row of eventRows as any[]) {
    const scheduleId = positiveInteger(row.schedule_id)
    const seriesId = positiveInteger(row.series_id)
    const seriesSlotId = positiveInteger(row.series_slot_id)
    const audienceId = positiveInteger(row.audience_id)
    const pairNumber = positiveInteger(row.pair_number)
    const dayOfWeek = Number(row.day_of_week)
    if (!scheduleId || !seriesId || !audienceId || !Number.isFinite(dayOfWeek)) continue

    const lessonType = classTypeLabel(row.classType_id == null ? null : Number(row.classType_id))
    const audienceName = String(row.audience_name ?? '').trim() || `Состав #${audienceId}`
    const audienceCourseNo = positiveInteger(row.audience_course_no)
    const subgroupParentName = String(row.subgroup_parent_name ?? '').trim()
    audienceMap.set(audienceId, {
      id: audienceId,
      name: audienceName,
      ...(row.audience_type ? { audienceType: String(row.audience_type) } : {}),
      ...(audienceCourseNo ? { courseNo: audienceCourseNo } : {}),
      ...(subgroupParentName ? { subgroupParentName } : {}),
      studentCount: Math.max(0, Number(row.student_count) || 0)
    })
    const audience = audienceMap.get(audienceId)!
    const studyGroupId = positiveInteger(row.study_group_id)
    const studyGroupName = String(row.study_group_name ?? '').trim()
    const studyGroupStudentCount = Math.max(0, Number(row.study_group_student_count) || 0)
    const groupCourseNo = positiveInteger(row.study_group_course_no) ?? audienceCourseNo
    const group = studyGroupId ? {
      id: studyGroupId,
      ...(Number(row.study_group_is_local) === 1 ? { isLocal: true } : {}),
      ...(groupCourseNo ? { courseNo: groupCourseNo } : {}),
      name: studyGroupName || `Группа #${studyGroupId}`,
      studentCount: studyGroupStudentCount,
      audienceIds: [audienceId]
    } : null
    const groupKey = group ? scheduleBoardStudyGroupKey(group) : null
    if (group && groupKey) {
      const existingGroup = studyGroupMap.get(groupKey)
      if (existingGroup) {
        if (!existingGroup.audienceIds.includes(audienceId)) existingGroup.audienceIds.push(audienceId)
        existingGroup.studentCount = Math.max(existingGroup.studentCount, studyGroupStudentCount)
        existingGroup.courseNo ??= group.courseNo
      } else {
        studyGroupMap.set(groupKey, { ...group, audienceIds: [...group.audienceIds] })
      }
    }
    const teacherId = positiveInteger(row.teacher_id)
    const teacherName = String(row.teacher_name ?? '').trim()
    const roomId = positiveInteger(row.room_id)
    const roomName = String(row.room_name ?? '').trim() || null
    const startTime = String(row.start_time ?? '').trim()
    const endTime = String(row.end_time ?? '').trim()
    const startWeek = positiveInteger(row.start_week)
    const endWeek = positiveInteger(row.end_week)
    const skipWeeks = Math.max(0, Number(row.skip_weeks) || 0)
    const weekParity = Math.max(0, Math.min(2, Number(row.week_parity) || 0))
    const scheduleRefs = parseScheduleRefs(row.schedule_refs)
    const eventKey = scheduleBoardEventKey({
      seriesId,
      seriesSlotId,
      dayOfWeek,
      pairNumber,
      startTime,
      endTime,
      roomId,
      roomName,
      startWeek,
      endWeek,
      skipWeeks
    })
    const existing = eventMap.get(eventKey)

    if (existing) {
      existing.event.scheduleId = Math.min(existing.event.scheduleId, scheduleId)
      existing.event.occurrenceCount = Math.max(
        existing.event.occurrenceCount,
        positiveInteger(row.occurrence_count) ?? 1
      )
      existing.event.isManualOverride ||= Boolean(row.is_manual_override)
      existing.event.manualOverrideMask = Math.max(
        existing.event.manualOverrideMask,
        Math.max(0, Number(row.manual_override_mask) || 0)
      )
      existing.event.lockMask = Math.max(
        existing.event.lockMask,
        Math.max(0, Number(row.lock_mask) || 0)
      )
      for (const ref of scheduleRefs) {
        existing.scheduleRefsById.set(ref.id, ref)
      }
      existing.event.scheduleRefs = Array.from(existing.scheduleRefsById.values())
      if (!existing.audienceIds.has(audienceId)) {
        existing.audienceIds.add(audienceId)
        existing.event.audiences.push(audience)
      }
      if (group) {
        const eventGroup = existing.event.studyGroups.find((candidate) => scheduleBoardStudyGroupKey(candidate) === groupKey)
        if (eventGroup) {
          if (!eventGroup.audienceIds.includes(audienceId)) eventGroup.audienceIds.push(audienceId)
          eventGroup.studentCount = Math.max(eventGroup.studentCount, studyGroupStudentCount)
        } else {
          existing.event.studyGroups.push(group)
        }
      }
      if (teacherId && teacherName && !existing.teacherIds.has(teacherId)) {
        existing.teacherIds.add(teacherId)
        existing.event.teachers.push({ id: teacherId, name: teacherName })
      }
      continue
    }

    const teachers = teacherId && teacherName ? [{ id: teacherId, name: teacherName }] : []
    eventMap.set(eventKey, {
      event: {
        scheduleId,
        scheduleRefs,
        seriesId,
        seriesSlotId,
        subjectName: subjectFromSeriesName(String(row.series_name ?? '').trim(), lessonType),
        lessonType,
        teacherName: teacherName || null,
        teachers,
        dayOfWeek,
        pairNumber,
        startTime,
        endTime,
        roomId,
        roomName,
        startWeek,
        endWeek,
        skipWeeks,
        weekParity,
        audienceId,
        audiences: [audience],
        studyGroups: group ? [group] : [],
        occurrenceCount: positiveInteger(row.occurrence_count) ?? 1,
        firstLessonDate: isoDateValue(row.first_lesson_date),
        lastLessonDate: isoDateValue(row.last_lesson_date),
        isManualOverride: Boolean(row.is_manual_override),
        manualOverrideMask: Math.max(0, Number(row.manual_override_mask) || 0),
        lockMask: Math.max(0, Number(row.lock_mask) || 0)
      },
      audienceIds: new Set([audienceId]),
      teacherIds: new Set(teacherId ? [teacherId] : []),
      scheduleRefsById: new Map(scheduleRefs.map((ref) => [ref.id, ref]))
    })
  }

  const events = Array.from(eventMap.values()).map(({ event, scheduleRefsById }) => {
    event.audiences.sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
    event.studyGroups.sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
    event.teachers.sort((left, right) => left.name.localeCompare(right.name, 'ru'))
    event.scheduleRefs = Array.from(scheduleRefsById.values()).sort((left, right) =>
      left.lessonDate.localeCompare(right.lessonDate) || left.id - right.id
    )
    event.audienceId = event.audiences[0]?.id ?? event.audienceId
    event.teacherName = event.teachers.map((teacher) => teacher.name).join(', ') || null
    return event
  })

  const audiences = Array.from(audienceMap.values()).sort((left, right) =>
    left.name.localeCompare(right.name, 'ru', { numeric: true })
  )
  const studyGroups = Array.from(studyGroupMap.values()).sort((left, right) =>
    left.name.localeCompare(right.name, 'ru', { numeric: true }) || left.id - right.id
  )

  if (process.env.NODE_ENV === 'development') {
    console.log('[loadScheduleBoard]', {
      facultyId,
      timetableId,
      academicYear: selectionRow?.academic_year ?? null,
      semester: selectionRow?.semester ?? null,
      week,
      audiences: audiences.length,
      events: events.length,
      unassignedItems: unassigned.items.length,
      totalMs: Number((performance.now() - startedAt).toFixed(1))
    })
  }

  return {
    selectedAcademicYear: String(selectionRow?.academic_year ?? '').trim() || null,
    selectedSemester: semesterValue(selectionRow?.semester),
    periods,
    bellSchemas,
    selectedBellSchemaId: positiveInteger(selectionRow?.bell_schema_id),
    timeSlots,
    audiences,
    studyGroups,
    audienceContexts,
    events,
    unassignedItems: unassigned.items,
    unassignedContextAvailable: unassigned.contextAvailable,
    unassignedError: unassigned.error
  }
}

type BoardMoveInput = {
  facultyId: number
  timetableId: number
  view: ScheduleBoardView
  seriesId: number
  seriesSlotId: number | null
  scheduleRefs: ScheduleBoardScheduleRef[]
  alternativeSlots?: ScheduleBoardTimeSlot[]
  target: {
    dayOfWeek: number
    pairNumber: number
    startTime: string
    endTime: string
    roomId?: number | null
    roomName?: string | null
  }
}

type BoardPlaceUnassignedSeriesInput = {
  facultyId: number
  timetableId: number
  view: ScheduleBoardView
  seriesId: number
  target: {
    dayOfWeek: number
    pairNumber: number
    startTime: string
    endTime: string
    roomId?: number | null
    roomName?: string | null
    audienceId?: number | null
    teacherId?: number | null
  }
}

type UnplacedSeriesPlacementContext = {
  seriesId: number
  seriesRowVersion: string
  timetableId: number
  classTypeId: number
  mainPrepodId: number | null
  teacherIds: number[]
  audienceIds: number[]
  weeksCount: number
  startDate: string
  endDate: string | null
  startWeek: number
  skipWeeks: number
  bellSchemaId: number
  defaultRoomId: number | null
  defaultRoomName: string | null
}

type RequestProvider = {
  request(): sql.Request
}

async function loadUnplacedSeriesPlacementContext(
  provider: RequestProvider,
  input: { facultyId: number; timetableId: number; seriesId: number }
): Promise<UnplacedSeriesPlacementContext | null> {
  const result = await provider.request()
    .input('faculty_id', sql.Int, input.facultyId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('series_id', sql.Int, input.seriesId)
    .query(await getFetchScheduleBoardUnplacedSeriesContextSql())
  const recordsets = result.recordsets as unknown as Array<Array<Record<string, unknown>>>
  const series = recordsets[0]?.[0]
  const metadata = recordsets[1]?.[0]
  if (!series || !metadata) return null

  const seriesRowVersion = rowVersionToHex(series.series_row_version)
  const timetableId = positiveInteger(series.timetable_id)
  const classTypeId = positiveInteger(series.classType_id)
  const storedMainPrepodId = positiveInteger(series.prepod_id)
  const weeksCount = positiveInteger(metadata.weeks_count)
  const startDate = isoDateValue(metadata.start_date)
  if (
    !seriesRowVersion
    || !timetableId
    || !classTypeId
    || !weeksCount
    || !startDate
  ) {
    return null
  }

  const teacherIds = uniquePositiveIds(
    (recordsets[2] ?? []).map((row) => positiveInteger(row.prepod_id))
  )
  const audienceIds = uniquePositiveIds(
    (recordsets[3] ?? []).map((row) => positiveInteger(row.audience_id))
  )
  const mainPrepodId = storedMainPrepodId ?? teacherIds[0] ?? null

  return {
    seriesId: input.seriesId,
    seriesRowVersion,
    timetableId,
    classTypeId,
    mainPrepodId,
    teacherIds,
    audienceIds,
    weeksCount,
    startDate,
    endDate: isoDateValue(metadata.end_date),
    startWeek: positiveInteger(metadata.start_week) ?? 1,
    skipWeeks: Math.max(0, Math.trunc(Number(metadata.skip_weeks) || 0)),
    bellSchemaId: positiveInteger(metadata.bellSchema_id) ?? 1,
    defaultRoomId: positiveInteger(metadata.room_id),
    defaultRoomName: String(metadata.room_name ?? '').trim() || null
  }
}

type CurrentScheduleRow = {
  id: number
  row_version: Buffer
  series_id: number
  series_slot_id: number | null
  occurrence_no: number | null
  is_manual_override: boolean | null
  is_cancelled: boolean | null
  timetable_id: number
  classType_id: number | null
  prepod_id: number | null
  room_id: number | null
  room_name: string | null
  paraNum: number | null
  startDt: Date
  endDt: Date
  lock_mask: number | null
  manual_override_mask: number | null
  linked_regular_count?: number | null
}

function parseDayOfWeek(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 5 ? parsed : null
}

function timeText(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return /^\d{2}:\d{2}$/.test(text) ? text : null
}

function withTime(date: Date, time: string): Date {
  const [hours, minutes] = time.split(':').map(Number)
  const next = new Date(date)
  next.setHours(hours, minutes, 0, 0)
  return next
}

function shiftedDate(source: Date, targetDayOfWeek: number): Date {
  const currentDayOfWeek = (source.getDay() + 6) % 7
  const next = new Date(source)
  next.setDate(next.getDate() + targetDayOfWeek - currentDayOfWeek)
  return next
}

function idsXml(refs: ScheduleBoardScheduleRef[]): string {
  return `<items>${refs.map((ref) => `<item id="${ref.id}" rowVersion="${ref.rowVersion}" />`).join('')}</items>`
}

function uniquePositiveIds(values: Array<number | null | undefined>): number[] {
  return Array.from(new Set(values
    .map((value) => Number(value))
    .filter((value) => Number.isSafeInteger(value) && value > 0)))
}

function rowVersionConflictResponse() {
  return {
    success: false,
    code: ROW_VERSION_CONFLICT,
    message: 'Занятие уже изменили в другой вкладке или другим пользователем. Обновите сетку расписания и повторите перенос.'
  }
}

function normalizedMoveScheduleRefs(input: BoardMoveInput): ScheduleBoardScheduleRef[] {
  return (input.scheduleRefs ?? [])
    .map((ref) => ({
      id: positiveInteger(ref.id),
      rowVersion: rowVersionToHex(ref.rowVersion),
      lessonDate: String(ref.lessonDate ?? '').trim()
    }))
    .filter((ref): ref is ScheduleBoardScheduleRef => Boolean(
      ref.id
      && ref.rowVersion
      && /^\d{4}-\d{2}-\d{2}$/.test(ref.lessonDate)
    ))
}

function previewMessage(messages: string[]): string {
  const unique = Array.from(new Set(messages.map((message) => message.trim()).filter(Boolean)))
  if (!unique.length) return 'Можно перенести: конфликтов не найдено.'
  const visible = unique.slice(0, 3)
  return unique.length > visible.length
    ? `${visible.join(' ')} Ещё конфликтов: ${unique.length - visible.length}.`
    : visible.join(' ')
}

type BoardPlacementRoom = {
  id: number | null
  name: string | null
  capacity?: number | null
}

type BoardPlacementResult = {
  checks: PlacementCheck[]
  hardViolations: PlacementViolation[]
}

async function checkBoardRowsPlacement({
  pool,
  rows,
  seriesId,
  timetableId,
  facultyId,
  target,
  teachersByScheduleId,
  audiencesByScheduleId,
  targetRoom,
  overrideRoom
}: {
  pool: sql.ConnectionPool
  rows: CurrentScheduleRow[]
  seriesId: number
  timetableId: number
  facultyId: number
  target: BoardAlternativeTarget
  teachersByScheduleId: Map<number, number[]>
  audiencesByScheduleId: Map<number, number[]>
  targetRoom?: BoardPlacementRoom | null
  overrideRoom: boolean
}): Promise<BoardPlacementResult> {
  const checks = await Promise.all(rows.map((row) => {
    const sourceDate = row.startDt instanceof Date ? row.startDt : new Date(row.startDt)
    const targetDate = shiftedDate(sourceDate, target.dayOfWeek)
    const startDt = withTime(targetDate, target.startTime)
    const endDt = withTime(targetDate, target.endTime)
    const nextRoomId = overrideRoom
      ? (targetRoom?.id ?? null)
      : (row.room_id == null ? null : Number(row.room_id))
    const nextRoomName = overrideRoom
      ? (targetRoom?.name ?? null)
      : (row.room_name == null ? null : String(row.room_name))

    return checkPlacement({
      scheduleId: Number(row.id),
      seriesId,
      timetableId,
      startDt,
      endDt,
      roomId: nextRoomId,
      roomName: nextRoomName,
      teacherIds: teachersByScheduleId.get(Number(row.id)) ?? uniquePositiveIds([row.prepod_id]),
      audienceIds: audiencesByScheduleId.get(Number(row.id)) ?? [],
      facultyId,
      roomCapacityFallback: targetRoom?.capacity ?? null
    }, pool)
  }))

  return {
    checks,
    hardViolations: checks.flatMap((check) =>
      check.violations.filter((violation) => violation.severity === 'hard')
    )
  }
}

function sourceBoardTarget(rows: CurrentScheduleRow[]): Pick<BoardAlternativeTarget, 'dayOfWeek' | 'pairNumber'> | null {
  const row = rows[0]
  if (!row) return null
  const sourceDate = row.startDt instanceof Date ? row.startDt : new Date(row.startDt)
  const pairNumber = positiveInteger(row.paraNum)
  if (Number.isNaN(sourceDate.getTime()) || !pairNumber) return null
  return {
    dayOfWeek: (sourceDate.getDay() + 6) % 7,
    pairNumber
  }
}

async function findTimeAlternatives({
  pool,
  rows,
  seriesId,
  timetableId,
  facultyId,
  requestedTarget,
  slots,
  teachersByScheduleId,
  audiencesByScheduleId,
  targetRoom,
  overrideRoom
}: {
  pool: sql.ConnectionPool
  rows: CurrentScheduleRow[]
  seriesId: number
  timetableId: number
  facultyId: number
  requestedTarget: BoardAlternativeTarget
  slots: ScheduleBoardTimeSlot[] | undefined
  teachersByScheduleId: Map<number, number[]>
  audiencesByScheduleId: Map<number, number[]>
  targetRoom?: BoardPlacementRoom | null
  overrideRoom: boolean
}): Promise<ScheduleBoardMoveAlternative[]> {
  const alternatives: ScheduleBoardMoveAlternative[] = []
  const candidates = nearestBoardTimeTargets({
    slots: normalizeBoardAlternativeSlots(slots),
    requested: requestedTarget,
    source: sourceBoardTarget(rows),
    limit: 6
  })
  const startedAt = performance.now()

  for (const candidate of candidates) {
    if (alternatives.length >= 2 || performance.now() - startedAt > 4500) break
    const result = await checkBoardRowsPlacement({
      pool,
      rows,
      seriesId,
      timetableId,
      facultyId,
      target: candidate,
      teachersByScheduleId,
      audiencesByScheduleId,
      targetRoom,
      overrideRoom
    })
    if (!result.hardViolations.length) {
      alternatives.push({
        kind: 'time',
        label: formatBoardTimeAlternative(candidate),
        dayOfWeek: candidate.dayOfWeek,
        pairNumber: candidate.pairNumber,
        startTime: candidate.startTime,
        endTime: candidate.endTime
      })
    }
  }

  return alternatives
}

function roomBuilding(room: RoomOption | undefined): string | null {
  return String(room?.buildingShort ?? room?.buildingName ?? '').trim() || null
}

async function findRoomAlternatives({
  pool,
  rows,
  seriesId,
  timetableId,
  facultyId,
  requestedTarget,
  teachersByScheduleId,
  audiencesByScheduleId,
  attemptedRoom,
  attemptedChecks
}: {
  pool: sql.ConnectionPool
  rows: CurrentScheduleRow[]
  seriesId: number
  timetableId: number
  facultyId: number
  requestedTarget: BoardAlternativeTarget
  teachersByScheduleId: Map<number, number[]>
  audiencesByScheduleId: Map<number, number[]>
  attemptedRoom: BoardPlacementRoom
  attemptedChecks: PlacementCheck[]
}): Promise<ScheduleBoardMoveAlternative[]> {
  try {
    const rooms = await getRoomOptions(facultyId)
    const selectedRoom = rooms.find((room) => Number(room.id) === attemptedRoom.id)
    const listenerCount = attemptedChecks.reduce<number | null>((maximum, check) => {
      const count = positiveInteger(check.listenerCount)
      return count == null ? maximum : Math.max(maximum ?? 0, count)
    }, null)
    const candidates = rankBoardRoomCandidates({
      rooms,
      excludedRoomId: attemptedRoom.id,
      listenerCount,
      preferredBuilding: roomBuilding(selectedRoom),
      limit: 5
    })
    const alternatives: ScheduleBoardMoveAlternative[] = []
    const startedAt = performance.now()

    for (const candidate of candidates) {
      if (alternatives.length >= 2 || performance.now() - startedAt > 4500) break
      const roomId = positiveInteger(candidate.id)
      const roomName = String(candidate.value ?? candidate.label ?? '').trim()
      if (!roomId || !roomName) continue
      const result = await checkBoardRowsPlacement({
        pool,
        rows,
        seriesId,
        timetableId,
        facultyId,
        target: requestedTarget,
        teachersByScheduleId,
        audiencesByScheduleId,
        targetRoom: {
          id: roomId,
          name: roomName,
          capacity: positiveInteger(candidate.capacity)
        },
        overrideRoom: true
      })
      if (!result.hardViolations.length) {
        alternatives.push({
          kind: 'room',
          label: roomName,
          roomId,
          roomName
        })
      }
    }

    return alternatives
  } catch (error) {
    console.warn('[previewScheduleBoardMove] Room alternatives are unavailable', error)
    return []
  }
}

export async function previewScheduleBoardMove(input: BoardMoveInput): Promise<ScheduleBoardMovePreview> {
  const facultyId = positiveInteger(input.facultyId)
  const timetableId = positiveInteger(input.timetableId)
  const seriesId = positiveInteger(input.seriesId)
  const seriesSlotId = positiveInteger(input.seriesSlotId)
  const targetDayOfWeek = parseDayOfWeek(input.target?.dayOfWeek)
  const targetPairNumber = positiveInteger(input.target?.pairNumber)
  const targetStartTime = timeText(input.target?.startTime)
  const targetEndTime = timeText(input.target?.endTime)
  const scheduleRefs = normalizedMoveScheduleRefs(input)

  if (!facultyId || !timetableId || !seriesId || !seriesSlotId || targetDayOfWeek == null || !targetPairNumber || !targetStartTime || !targetEndTime) {
    return { allowed: false, message: 'Не удалось определить занятие или целевую ячейку.', alternatives: [] }
  }
  if (!scheduleRefs.length) {
    return { allowed: false, message: 'Обновите сетку расписания: в карточке нет актуальных версий занятий.', alternatives: [] }
  }

  try {
    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })

    const targetRoomId = input.view === 'rooms'
      ? positiveInteger(input.target.roomId)
      : null
    const targetRoomName = input.view === 'rooms'
      ? String(input.target.roomName ?? '').trim() || null
      : null
    if (input.view === 'rooms' && !targetRoomId && !targetRoomName) {
      return { allowed: false, message: 'Выберите конкретную аудиторию.', alternatives: [] }
    }

    const pool = await getMsuSchedDbPool()
    const currentResult = await pool.request()
      .input('series_id', sql.Int, seriesId)
      .input('series_slot_id', sql.Int, seriesSlotId)
      .input('timetable_id', sql.Int, timetableId)
      .input('faculty_id', sql.Int, facultyId)
      .input('refs_xml', sql.NVarChar(sql.MAX), idsXml(scheduleRefs))
      .query<CurrentScheduleRow>(await getPreviewScheduleBoardMoveSql())

    const rows = currentResult.recordsets[0] as unknown as CurrentScheduleRow[]
    if (
      rows.length !== scheduleRefs.length
      || Number(rows[0]?.linked_regular_count ?? 0) !== scheduleRefs.length
    ) {
      return { allowed: false, message: 'Занятия уже изменились. Обновите сетку расписания перед переносом.', alternatives: [] }
    }
    if (rows.some((row) => Number(row.lock_mask) > 0)) {
      return { allowed: false, message: 'Размещение закреплено. Сначала снимите закрепление в редакторе занятия.', alternatives: [] }
    }

    const teachersByScheduleId = new Map<number, number[]>()
    for (const row of currentResult.recordsets[1] as unknown as Array<{ schedule_id: number; prepod_id: number | null }>) {
      const scheduleId = Number(row.schedule_id)
      const teacherId = positiveInteger(row.prepod_id)
      if (!teacherId) continue
      teachersByScheduleId.set(scheduleId, uniquePositiveIds([...(teachersByScheduleId.get(scheduleId) ?? []), teacherId]))
    }

    const audiencesByScheduleId = new Map<number, number[]>()
    for (const row of currentResult.recordsets[2] as unknown as Array<{ schedule_id: number; audience_id: number | null }>) {
      const scheduleId = Number(row.schedule_id)
      const audienceId = positiveInteger(row.audience_id)
      if (!audienceId) continue
      audiencesByScheduleId.set(scheduleId, uniquePositiveIds([...(audiencesByScheduleId.get(scheduleId) ?? []), audienceId]))
    }

    const requestedTarget: BoardAlternativeTarget = {
      dayOfWeek: targetDayOfWeek,
      pairNumber: targetPairNumber,
      startTime: targetStartTime,
      endTime: targetEndTime
    }
    const attemptedRoom: BoardPlacementRoom = {
      id: input.view === 'rooms'
        ? targetRoomId
        : (rows[0]?.room_id == null ? null : Number(rows[0].room_id)),
      name: input.view === 'rooms'
        ? targetRoomName
        : (rows[0]?.room_name == null ? null : String(rows[0].room_name))
    }
    const attempted = await checkBoardRowsPlacement({
      pool,
      rows,
      seriesId,
      timetableId,
      facultyId,
      target: requestedTarget,
      teachersByScheduleId,
      audiencesByScheduleId,
      targetRoom: attemptedRoom,
      overrideRoom: input.view === 'rooms'
    })
    const hardMessages = attempted.hardViolations.map((violation) => violation.message)
    const capacityWarnings = new Set<string>()
    for (const check of attempted.checks) collectRoomCapacityWarnings(capacityWarnings, check)
    const alternatives: ScheduleBoardMoveAlternative[] = []

    if (hardMessages.length) {
      alternatives.push(...await findTimeAlternatives({
        pool,
        rows,
        seriesId,
        timetableId,
        facultyId,
        requestedTarget,
        slots: input.alternativeSlots,
        teachersByScheduleId,
        audiencesByScheduleId,
        targetRoom: attemptedRoom,
        overrideRoom: input.view === 'rooms'
      }))

      const canBeSolvedByRoom = attempted.hardViolations.every(
        (violation) => violation.ruleCode === 'ROOM_OVERLAP'
      )
      if (canBeSolvedByRoom && attemptedRoom.id) {
        alternatives.push(...await findRoomAlternatives({
          pool,
          rows,
          seriesId,
          timetableId,
          facultyId,
          requestedTarget,
          teachersByScheduleId,
          audiencesByScheduleId,
          attemptedRoom,
          attemptedChecks: attempted.checks
        }))
      }
    }

    return {
      allowed: hardMessages.length === 0,
      message: !hardMessages.length && capacityWarnings.size
        ? `Недостаточно мест. ${[...capacityWarnings].join(' ')}`
        : previewMessage(hardMessages),
      hasCapacityWarning: capacityWarnings.size > 0,
      alternatives
    }
  } catch (error) {
    console.error('previewScheduleBoardMove error:', error)
    return {
      allowed: false,
      message: error instanceof Error ? error.message : 'Не удалось проверить целевую ячейку.',
      alternatives: []
    }
  }
}

export async function moveScheduleBoardEvent(input: BoardMoveInput): Promise<{
  success: boolean
  message: string
  code?: string
  capacityWarnings?: string[]
}> {
  const facultyId = positiveInteger(input.facultyId)
  const timetableId = positiveInteger(input.timetableId)
  const seriesId = positiveInteger(input.seriesId)
  const seriesSlotId = positiveInteger(input.seriesSlotId)
  const targetDayOfWeek = parseDayOfWeek(input.target?.dayOfWeek)
  const targetPairNumber = positiveInteger(input.target?.pairNumber)
  const targetStartTime = timeText(input.target?.startTime)
  const targetEndTime = timeText(input.target?.endTime)
  const scheduleRefs = normalizedMoveScheduleRefs(input)

  if (!facultyId || !timetableId || !seriesId || !seriesSlotId || targetDayOfWeek == null || !targetPairNumber || !targetStartTime || !targetEndTime) {
    return { success: false, message: 'Не удалось определить занятие или целевую ячейку сетки расписания.' }
  }
  if (!scheduleRefs.length) {
    return { success: false, message: 'В карточке нет версий занятий для безопасного переноса. Обновите сетку расписания.' }
  }
  for (const ref of scheduleRefs) {
    try {
      requireExpectedRowVersion(ref.rowVersion, 'Schedule')
    } catch {
      return { success: false, message: 'В карточке нет корректной версии занятия. Обновите сетку расписания.' }
    }
  }

  let actor: Awaited<ReturnType<typeof authorize>>
  try {
    actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: timetableId }
    })
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Недостаточно прав для изменения сетки расписания.'
    }
  }

  const pool = await getMsuSchedDbPool()
  const tx = pool.transaction()
  await tx.begin()

  try {
    const beforeJson = await getSeriesAuditSnapshot(tx, seriesId)
    if (!beforeJson) throw new Error(`Занятие ID ${seriesId} не найдено.`)

    const refsXml = idsXml(scheduleRefs)
    const currentResult = await tx.request()
      .input('series_id', sql.Int, seriesId)
      .input('series_slot_id', sql.Int, seriesSlotId)
      .input('timetable_id', sql.Int, timetableId)
      .input('faculty_id', sql.Int, facultyId)
      .input('refs_xml', sql.NVarChar(sql.MAX), refsXml)
      .query<CurrentScheduleRow>(`
        SET NOCOUNT ON;

        DECLARE @Expected TABLE (
          schedule_id INT NOT NULL PRIMARY KEY,
          expected_row_version BINARY(8) NOT NULL
        );

        DECLARE @document XML = CONVERT(XML, @refs_xml);

        INSERT INTO @Expected (schedule_id, expected_row_version)
        SELECT
          CONVERT(INT, item.node.value('(@id)[1]', 'NVARCHAR(20)')),
          CONVERT(BINARY(8), item.node.value('(@rowVersion)[1]', 'NVARCHAR(16)'), 2)
        FROM @document.nodes('/items/item') AS item(node);

        SELECT
          schedule.id,
          schedule.row_version,
          schedule.series_id,
          schedule.series_slot_id,
          schedule.occurrence_no,
          schedule.is_manual_override,
          schedule.is_cancelled,
          series.timetable_id,
          schedule.classType_id,
          schedule.prepod_id,
          schedule.room_id,
          COALESCE(NULLIF(LTRIM(RTRIM(schedule.room_name)), N''), NULLIF(LTRIM(RTRIM(room.[Number])), N'')) AS room_name,
          schedule.paraNum,
          schedule.startDt,
          schedule.endDt,
          schedule.lock_mask,
          schedule.manual_override_mask,
          (
            SELECT COUNT(*)
            FROM dbo.Schedule AS linked_schedule
            WHERE linked_schedule.series_id = @series_id
              AND linked_schedule.series_slot_id = @series_slot_id
              AND ISNULL(linked_schedule.is_manual_override, 0) = 0
              AND ISNULL(linked_schedule.is_cancelled, 0) = 0
          ) AS linked_regular_count
        FROM @Expected AS expected
        INNER JOIN dbo.Schedule AS schedule WITH (UPDLOCK, HOLDLOCK)
          ON schedule.id = expected.schedule_id
         AND schedule.row_version = expected.expected_row_version
         AND schedule.series_slot_id = @series_slot_id
         AND ISNULL(schedule.is_manual_override, 0) = 0
         AND ISNULL(schedule.is_cancelled, 0) = 0
        INNER JOIN dbo.Series AS series WITH (UPDLOCK, HOLDLOCK)
          ON series.id = schedule.series_id
         AND series.id = @series_id
         AND series.timetable_id = @timetable_id
        INNER JOIN dbo.Timetable AS timetable WITH (UPDLOCK, HOLDLOCK)
          ON timetable.id = series.timetable_id
         AND timetable.is_working = 1
        INNER JOIN dbo.Facultet AS faculty
          ON faculty.id = timetable.facultet_id
         AND faculty.NFirm = @faculty_id
        LEFT JOIN dbo.Room AS room
          ON room.id = schedule.room_id
        ORDER BY schedule.startDt, schedule.id;

        SELECT
          schedule.id AS schedule_id,
          COALESCE(link.prepod_id, schedule.prepod_id) AS prepod_id
        FROM dbo.Schedule AS schedule
        INNER JOIN @Expected AS expected
          ON expected.schedule_id = schedule.id
        LEFT JOIN dbo.x_Schedule_Prepod AS link
          ON link.schedule_id = schedule.id
        WHERE schedule.series_id = @series_id
          AND COALESCE(link.prepod_id, schedule.prepod_id) IS NOT NULL;

        SELECT
          link.schedule_id,
          link.audience_id
        FROM dbo.x_Schedule_Audience AS link
        INNER JOIN @Expected AS expected
          ON expected.schedule_id = link.schedule_id;
      `)

    const rows = currentResult.recordsets[0] as unknown as CurrentScheduleRow[]
    if (
      rows.length !== scheduleRefs.length
      || Number(rows[0]?.linked_regular_count ?? 0) !== scheduleRefs.length
    ) {
      throwRowVersionConflict('Schedule')
    }

    if (rows.some((row) => Number(row.lock_mask) > 0)) {
      throw new Error('Размещение закреплено. Снимите закрепление в редакторе занятия перед переносом.')
    }

    const teachersByScheduleId = new Map<number, number[]>()
    for (const row of currentResult.recordsets[1] as unknown as Array<{ schedule_id: number; prepod_id: number | null }>) {
      const scheduleId = Number(row.schedule_id)
      const teacherId = positiveInteger(row.prepod_id)
      if (!teacherId) continue
      teachersByScheduleId.set(scheduleId, uniquePositiveIds([...(teachersByScheduleId.get(scheduleId) ?? []), teacherId]))
    }

    const audiencesByScheduleId = new Map<number, number[]>()
    for (const row of currentResult.recordsets[2] as unknown as Array<{ schedule_id: number; audience_id: number | null }>) {
      const scheduleId = Number(row.schedule_id)
      const audienceId = positiveInteger(row.audience_id)
      if (!audienceId) continue
      audiencesByScheduleId.set(scheduleId, uniquePositiveIds([...(audiencesByScheduleId.get(scheduleId) ?? []), audienceId]))
    }

    const targetRoomId = input.view === 'rooms'
      ? positiveInteger(input.target.roomId)
      : null
    const targetRoomName = input.view === 'rooms'
      ? String(input.target.roomName ?? '').trim() || null
      : null

    if (input.view === 'rooms' && !targetRoomId && !targetRoomName) {
      throw new Error('Нельзя перенести занятие в колонку без аудитории. Выберите конкретную аудиторию.')
    }

    const preparedRows: Array<{
      row: CurrentScheduleRow
      startDt: Date
      endDt: Date
      roomId: number | null
      roomName: string | null
    }> = []

    const capacityWarnings = new Set<string>()
    for (const row of rows) {
      const sourceDate = row.startDt instanceof Date ? row.startDt : new Date(row.startDt)
      const targetDate = shiftedDate(sourceDate, targetDayOfWeek)
      const startDt = withTime(targetDate, targetStartTime)
      const endDt = withTime(targetDate, targetEndTime)
      const nextRoomId = input.view === 'rooms' ? targetRoomId : (row.room_id == null ? null : Number(row.room_id))
      const nextRoomName = input.view === 'rooms' ? targetRoomName : (row.room_name == null ? null : String(row.room_name))
      const teacherIds = teachersByScheduleId.get(Number(row.id)) ?? uniquePositiveIds([row.prepod_id])
      const audienceIds = audiencesByScheduleId.get(Number(row.id)) ?? []

      const placementCheck = await checkPlacement({
        scheduleId: Number(row.id),
        seriesId,
        timetableId,
        startDt,
        endDt,
        roomId: nextRoomId,
        roomName: nextRoomName,
        teacherIds,
        audienceIds,
        facultyId
      }, tx)

      collectRoomCapacityWarnings(capacityWarnings, placementCheck)
      if (!placementCheck.allowed) {
        throw new Error(placementCheck.violations
          .filter((violation) => violation.severity === 'hard')
          .map((violation) => violation.message)
          .join('\n'))
      }

      preparedRows.push({
        row,
        startDt,
        endDt,
        roomId: nextRoomId,
        roomName: nextRoomName
      })
    }

    const slotRoomId = input.view === 'rooms'
      ? targetRoomId
      : (rows[0]?.room_id == null ? null : Number(rows[0].room_id))
    const slotRoomName = input.view === 'rooms'
      ? targetRoomName
      : (rows[0]?.room_name == null ? null : String(rows[0].room_name))

    await ensureScheduleRoomRefs(tx, [slotRoomId])

    const slotUpdate = await tx.request()
      .input('series_id', sql.Int, seriesId)
      .input('series_slot_id', sql.Int, seriesSlotId)
      .input('day_of_week', sql.TinyInt, targetDayOfWeek)
      .input('para_num', sql.Int, targetPairNumber)
      .input('start_time', sql.NVarChar(5), targetStartTime)
      .input('end_time', sql.NVarChar(5), targetEndTime)
      .input('room_id', sql.Int, slotRoomId)
      .input('room_name', sql.NVarChar(200), slotRoomName)
      .query(`
        SET NOCOUNT ON;

        DECLARE @slot_index TINYINT;
        SELECT @slot_index = slot_index
        FROM dbo.SeriesSlot WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @series_slot_id AND series_id = @series_id;

        IF EXISTS (
          SELECT 1 FROM dbo.SeriesSlot WITH (UPDLOCK, HOLDLOCK)
          WHERE series_id = @series_id AND day_of_week = @day_of_week
            AND slot_index = @slot_index AND id <> @series_slot_id AND is_active = 1
        )
        BEGIN
          SELECT TOP (1) @slot_index = candidate.slot_index
          FROM (SELECT 0 AS slot_index UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5) AS candidate
          WHERE NOT EXISTS (
            SELECT 1 FROM dbo.SeriesSlot occupied
            WHERE occupied.series_id = @series_id AND occupied.day_of_week = @day_of_week
              AND occupied.slot_index = candidate.slot_index AND occupied.id <> @series_slot_id AND occupied.is_active = 1
          )
          ORDER BY candidate.slot_index;
        END;

        IF @slot_index IS NULL
          THROW 51041, N'На выбранный день уже размещено 6 проведений занятия.', 1;

        DECLARE @para_num_id INT;
        SELECT TOP (1) @para_num_id = id
        FROM dbo.ParaNum
        WHERE [Number] = @para_num;

        IF @para_num_id IS NULL
          THROW 51042, N'Для выбранной пары не найдена запись ParaNum.', 1;

        UPDATE dbo.SeriesSlot WITH (UPDLOCK, HOLDLOCK)
        SET day_of_week = @day_of_week,
            slot_index = @slot_index,
            paraNum_id = @para_num_id,
            para_num = @para_num,
            start_time = CONVERT(TIME(0), @start_time),
            end_time = CONVERT(TIME(0), @end_time),
            room_id = @room_id,
            room_name = @room_name,
            is_active = 1,
            updated_at = SYSUTCDATETIME()
        WHERE id = @series_slot_id
          AND series_id = @series_id;

        DECLARE @affected INT = @@ROWCOUNT;

        IF COL_LENGTH(N'dbo.SeriesSlot', N'placement_mode') IS NOT NULL
        BEGIN
          EXEC sp_executesql
            N'UPDATE dbo.SeriesSlot SET placement_mode = ''pair'' WHERE id = @id AND series_id = @series_id',
            N'@id INT, @series_id INT',
            @id = @series_slot_id,
            @series_id = @series_id;
        END;

        IF COL_LENGTH(N'dbo.SeriesSlot', N'time_override') IS NOT NULL
        BEGIN
          EXEC sp_executesql
            N'UPDATE dbo.SeriesSlot SET time_override = 0 WHERE id = @id AND series_id = @series_id',
            N'@id INT, @series_id INT',
            @id = @series_slot_id,
            @series_id = @series_id;
        END;

        SELECT @affected AS affected;
      `)
    if (Number(slotUpdate.recordset?.[0]?.affected ?? 0) !== 1) {
      throw new Error('Периодичность занятия больше не найдена. Обновите сетку расписания.')
    }

    for (const prepared of preparedRows) {
      const { row, startDt, endDt, roomId: nextRoomId, roomName: nextRoomName } = prepared
      const currentRowVersion = requireExpectedRowVersion(rowVersionToHex(row.row_version), 'Schedule')
      const updateResult = await tx.request()
        .input('schedule_id', sql.Int, Number(row.id))
        .input('expected_row_version', sql.VarBinary(8), currentRowVersion)
        .input('start_dt', sql.DateTime2, startDt)
        .input('end_dt', sql.DateTime2, endDt)
        .input('para_num', sql.Int, targetPairNumber)
        .input('room_id', sql.Int, nextRoomId)
        .input('room_name', sql.NVarChar(200), nextRoomName)
        .query(`
          UPDATE dbo.Schedule
          SET startDt = @start_dt,
              endDt = @end_dt,
              paraNum = @para_num,
              room_id = @room_id,
              room_name = @room_name,
              is_manual_override = 0,
              manual_override_mask = 0,
              manual_override_at = NULL,
              is_cancelled = 0,
              updated_at = SYSUTCDATETIME()
          OUTPUT INSERTED.row_version AS row_version
          WHERE id = @schedule_id
            AND row_version = @expected_row_version;
        `)
      if (!rowVersionToHex(updateResult.recordset?.[0]?.row_version)) {
        throwRowVersionConflict('Schedule')
      }
    }

    const afterJson = await getSeriesAuditSnapshot(tx, seriesId)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId,
      entityType: 'Series',
      entityId: seriesId,
      operation: 'UPDATE',
      reason: input.view === 'rooms'
        ? 'Пакетный перенос периодичности занятия с изменением аудитории'
        : 'Пакетный перенос периодичности занятия',
      beforeJson,
      afterJson
    })

    await tx.commit()
    return {
      success: true,
      message: `Перенесена периодичность занятия. Обновлено проведений: ${rows.length}.`,
      capacityWarnings: [...capacityWarnings]
    }
  } catch (error) {
    await tx.rollback()
    console.error('moveScheduleBoardEvent error:', error)
    const rowVersionFailure = parseRowVersionFailure(error)
    if (rowVersionFailure?.code === ROW_VERSION_CONFLICT) {
      return rowVersionConflictResponse()
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось перенести занятие в сетке расписания.'
    }
  }
}

function resourceIdsXml(values: number[], elementName: 'teacher' | 'audience'): string {
  return `<ids>${values.map((value) => `<${elementName} id="${value}" />`).join('')}</ids>`
}

function occurrencesXml(occurrences: ScheduleBoardUnassignedOccurrence[]): string {
  return `<occurrences>${occurrences.map((occurrence, rowNumber) => (
    `<occurrence rowNumber="${rowNumber}" occurrenceNo="${occurrence.occurrenceNo}" startDt="${occurrence.startDt}" endDt="${occurrence.endDt}" />`
  )).join('')}</occurrences>`
}

function unassignedSeriesTargetIssue(
  input: BoardPlaceUnassignedSeriesInput,
  context: UnplacedSeriesPlacementContext
): string | null {
  if (!context.audienceIds.length) return 'У занятия не выбран состав слушателей.'

  if (input.view === 'rooms') {
    return positiveInteger(input.target.roomId) || String(input.target.roomName ?? '').trim()
      ? null
      : 'Выберите колонку конкретной аудитории.'
  }

  if (input.view === 'audiences') {
    const audienceId = positiveInteger(input.target.audienceId)
    return audienceId && context.audienceIds.includes(audienceId)
      ? null
      : 'Перетащите занятие в колонку одного из его составов слушателей.'
  }

  if (input.view === 'teachers') {
    const teacherId = positiveInteger(input.target.teacherId)
    return teacherId && context.teacherIds.includes(teacherId)
      ? null
      : 'Перетащите занятие в колонку одного из его преподавателей.'
  }

  return 'Не удалось определить разрез сетки расписания.'
}

function buildUnassignedSeriesTargetOccurrences(
  input: BoardPlaceUnassignedSeriesInput,
  context: UnplacedSeriesPlacementContext
): ScheduleBoardUnassignedOccurrence[] {
  return buildScheduleBoardUnassignedOccurrences({
    startDate: context.startDate,
    endDate: context.endDate,
    weeksCount: context.weeksCount,
    startWeek: context.startWeek,
    skipWeeks: context.skipWeeks,
    dayOfWeek: input.target.dayOfWeek,
    startTime: input.target.startTime,
    endTime: input.target.endTime
  })
}

async function checkUnassignedSeriesOccurrences(
  provider: RequestProvider,
  input: BoardPlaceUnassignedSeriesInput,
  context: UnplacedSeriesPlacementContext,
  occurrences: ScheduleBoardUnassignedOccurrence[]
): Promise<{ messages: string[]; capacityWarnings: string[] }> {
  const roomId = positiveInteger(input.target.roomId) ?? context.defaultRoomId
  const roomName = positiveInteger(input.target.roomId)
    ? String(input.target.roomName ?? '').trim() || null
    : context.defaultRoomName
  const messages = new Set<string>()
  const capacityWarnings = new Set<string>()

  for (const occurrence of occurrences) {
    const placement = await checkPlacement({
      seriesId: context.seriesId,
      timetableId: context.timetableId,
      startDt: new Date(occurrence.startDt),
      endDt: new Date(occurrence.endDt),
      roomId,
      roomName,
      teacherIds: context.teacherIds,
      audienceIds: context.audienceIds,
      facultyId: input.facultyId
    }, provider)
    collectRoomCapacityWarnings(capacityWarnings, placement)
    for (const violation of placement.violations) {
      if (violation.severity === 'hard') messages.add(violation.message)
    }
  }

  return { messages: [...messages], capacityWarnings: [...capacityWarnings] }
}

function normalizedUnassignedPlacementInput(
  input: BoardPlaceUnassignedSeriesInput
): BoardPlaceUnassignedSeriesInput | null {
  const facultyId = positiveInteger(input.facultyId)
  const timetableId = positiveInteger(input.timetableId)
  const seriesId = positiveInteger(input.seriesId)
  const dayOfWeek = parseDayOfWeek(input.target?.dayOfWeek)
  const pairNumber = positiveInteger(input.target?.pairNumber)
  const startTime = timeText(input.target?.startTime)
  const endTime = timeText(input.target?.endTime)
  if (
    !facultyId
    || !timetableId
    || !seriesId
    || dayOfWeek == null
    || !pairNumber
    || !startTime
    || !endTime
    || endTime <= startTime
    || !['audiences', 'rooms', 'teachers'].includes(input.view)
  ) {
    return null
  }

  return {
    ...input,
    facultyId,
    timetableId,
    seriesId,
    target: {
      ...input.target,
      dayOfWeek,
      pairNumber,
      startTime,
      endTime
    }
  }
}

export async function previewScheduleBoardUnassignedSeries(
  rawInput: BoardPlaceUnassignedSeriesInput
): Promise<ScheduleBoardMovePreview> {
  const input = normalizedUnassignedPlacementInput(rawInput)
  if (!input) {
    return { allowed: false, message: 'Не удалось определить занятие или целевую ячейку.', alternatives: [] }
  }

  try {
    await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: input.timetableId }
    })
    const pool = await getMsuSchedDbPool()
    const context = await loadUnplacedSeriesPlacementContext(pool, input)
    if (!context) {
      return {
        allowed: false,
        message: 'Занятие уже размещено, изменилось или не содержит календарных параметров. Обновите сетку расписания.',
        alternatives: []
      }
    }

    const targetIssue = unassignedSeriesTargetIssue(input, context)
    if (targetIssue) return { allowed: false, message: targetIssue, alternatives: [] }
    const occurrences = buildUnassignedSeriesTargetOccurrences(input, context)
    if (!occurrences.length) {
      return {
        allowed: false,
        message: 'Календарный шаблон занятия не создаёт проведений для выбранной ячейки.',
        alternatives: []
      }
    }

    const { messages, capacityWarnings } = await checkUnassignedSeriesOccurrences(pool, input, context, occurrences)
    const roomSelected = Boolean(positiveInteger(input.target.roomId) ?? context.defaultRoomId)
    return {
      allowed: messages.length === 0,
      hasCapacityWarning: capacityWarnings.length > 0,
      message: messages.length
        ? previewMessage(messages)
        : capacityWarnings.length
          ? `Недостаточно мест. ${capacityWarnings.join(' ')}`
          : roomSelected
            ? `Можно разместить занятие. Будет создано проведений: ${occurrences.length}.`
            : `Время свободно. После отпускания карточки выберите аудиторию. Будет создано занятий: ${occurrences.length}.`,
      alternatives: []
    }
  } catch (error) {
    console.error('previewScheduleBoardUnassignedSeries error:', error)
    return {
      allowed: false,
      message: error instanceof Error ? error.message : 'Не удалось проверить размещение занятия.',
      alternatives: []
    }
  }
}

export async function placeScheduleBoardUnassignedSeries(
  rawInput: BoardPlaceUnassignedSeriesInput
): Promise<{ success: boolean; message: string; capacityWarnings?: string[] }> {
  const input = normalizedUnassignedPlacementInput(rawInput)
  if (!input) {
    return { success: false, message: 'Не удалось определить занятие или целевую ячейку.' }
  }

  let actor: Awaited<ReturnType<typeof authorize>>
  try {
    actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: input.timetableId }
    })
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Недостаточно прав для размещения занятия.'
    }
  }

  const pool = await getMsuSchedDbPool()
  const tx = pool.transaction()
  await tx.begin()

  try {
    const lockResult = await tx.request()
      .input('faculty_id', sql.Int, input.facultyId)
      .input('timetable_id', sql.Int, input.timetableId)
      .input('series_id', sql.Int, input.seriesId)
      .query(`
        SELECT series.id
        FROM dbo.Series AS series WITH (UPDLOCK, HOLDLOCK)
        INNER JOIN dbo.Timetable AS timetable
          ON timetable.id = series.timetable_id
         AND timetable.id = @timetable_id
         AND timetable.is_working = 1
        INNER JOIN dbo.Facultet AS faculty
          ON faculty.id = timetable.facultet_id
         AND faculty.NFirm = @faculty_id
        WHERE series.id = @series_id;
      `)
    if (!lockResult.recordset?.length) {
      throw new Error('Занятие не относится к выбранному рабочему расписанию.')
    }

    const context = await loadUnplacedSeriesPlacementContext(tx, input)
    if (!context) {
      throw new Error('Занятие уже размещено, изменилось или не содержит календарных параметров. Обновите сетку расписания.')
    }
    const targetIssue = unassignedSeriesTargetIssue(input, context)
    if (targetIssue) throw new Error(targetIssue)
    const selectedRoomId = positiveInteger(input.target.roomId) ?? context.defaultRoomId
    const selectedRoomName = positiveInteger(input.target.roomId)
      ? String(input.target.roomName ?? '').trim() || null
      : context.defaultRoomName
    if (!selectedRoomId) {
      throw new Error('Перед размещением занятия выберите аудиторию.')
    }

    const occurrences = buildUnassignedSeriesTargetOccurrences(input, context)
    if (!occurrences.length) {
      throw new Error('Календарный шаблон занятия не создаёт проведений для выбранной ячейки.')
    }
    const { messages, capacityWarnings } = await checkUnassignedSeriesOccurrences(tx, input, context, occurrences)
    if (messages.length) throw new Error(messages.join('\n'))

    const beforeJson = await getSeriesAuditSnapshot(tx, context.seriesId)
    if (!beforeJson) throw new Error(`Занятие ID ${context.seriesId} не найдено.`)

    const expectedSeriesRowVersion = requireExpectedRowVersion(context.seriesRowVersion, 'Series')
    await ensureScheduleRoomRefs(tx, [selectedRoomId])
    const placementResult = await tx.request()
      .input('faculty_id', sql.Int, input.facultyId)
      .input('timetable_id', sql.Int, input.timetableId)
      .input('series_id', sql.Int, context.seriesId)
      .input('expected_series_row_version', sql.VarBinary(8), expectedSeriesRowVersion)
      .input('day_of_week', sql.TinyInt, input.target.dayOfWeek)
      // SeriesSlot.slot_index remains storage compatibility only. A new series has
      // no occupied storage positions, so the first neutral position is sufficient.
      .input('slot_index', sql.TinyInt, 0)
      .input('para_num', sql.Int, input.target.pairNumber)
      .input('start_time', sql.NVarChar(5), input.target.startTime)
      .input('end_time', sql.NVarChar(5), input.target.endTime)
      .input('room_id', sql.Int, selectedRoomId)
      .input('room_name', sql.NVarChar(200), selectedRoomName)
      .input('bell_schema_id', sql.Int, context.bellSchemaId)
      .input('start_week', sql.Int, context.startWeek)
      .input('end_week', sql.Int, context.weeksCount)
      .input('skip_weeks', sql.TinyInt, context.skipWeeks)
      .input('class_type_id', sql.Int, context.classTypeId)
      .input('main_prepod_id', sql.Int, context.mainPrepodId)
      .input('occurrences_xml', sql.NVarChar(sql.MAX), occurrencesXml(occurrences))
      .input('teacher_ids_xml', sql.NVarChar(sql.MAX), resourceIdsXml(context.teacherIds, 'teacher'))
      .input('audience_ids_xml', sql.NVarChar(sql.MAX), resourceIdsXml(context.audienceIds, 'audience'))
      .query(await getPlaceScheduleBoardUnplacedSeriesSql())

    const createdCount = Number(placementResult.recordset?.[0]?.created_schedule_count ?? 0)
    if (createdCount !== occurrences.length) {
      throw new Error('Не удалось создать полный набор проведений занятия.')
    }

    const afterJson = await getSeriesAuditSnapshot(tx, context.seriesId)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: input.timetableId,
      entityType: 'Series',
      entityId: context.seriesId,
      operation: 'UPDATE',
      reason: 'Первичное размещение занятия в сетке расписания',
      beforeJson,
      afterJson
    })

    await tx.commit()
    return {
      success: true,
      message: `Занятие размещено. Создано проведений: ${createdCount}.`,
      capacityWarnings
    }
  } catch (error) {
    try {
      await tx.rollback()
    } catch (rollbackError) {
      const rollbackCode = rollbackError && typeof rollbackError === 'object' && 'code' in rollbackError
        ? String(rollbackError.code)
        : ''
      if (rollbackCode !== 'EABORT') {
        console.error('placeScheduleBoardUnassignedSeries rollback error:', rollbackError)
      }
    }
    console.error('placeScheduleBoardUnassignedSeries error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось разместить занятие.'
    }
  }
}
