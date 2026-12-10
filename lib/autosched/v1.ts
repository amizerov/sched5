// Первая версия алгоритма автоматического создания серий будет реализована здесь.
'use server'

import sql from 'mssql'
import { getDbPool } from '@/lib/db'
import { getRoomOptions, type RoomOption } from '@/lib/rooms'
import { syncSeriesAudiencesFromPlanLoads } from '@/lib/audiences'
import { upsertSeriesPlanLoadLink } from '@/lib/seriesPlanLoads'
import { validatePlanLoadAudienceAssignments, validatePlanLoadsForScheduling } from '@/lib/plan-load-validation'
import {
  loadSeriesPageData,
  type PlannedLoadWithSeriesItem
} from '@/app/schedule/series/actions'
import {
  getTermDates,
  syncSeriesTemplate,
  type SeriesTemplateData,
  type SeriesTemplateSlot
} from '@/app/schedule/series/new/actions'

const DEFAULT_BELL_SCHEMA_ID = 1
const MAX_ROOMS_FOR_SOLVER = 20
const MAX_ROOM_ALTERNATIVES_PER_TIME = 4
const DEFAULT_SEARCH_NODE_LIMIT = 150_000

export interface AutoScheduleV1Input {
  /** В проекте timetable и schedule — один и тот же идентификатор. */
  scheduleId?: number | null
  timetableId?: number | null
  facultyId: number
  educPlanId: number
  subPlanId: number
  academicYearStart: number
  kurs: number
  semestr: number
  formEducId?: number | null
  typeBusinessId?: number | null

  /** Можно не передавать, если для контекста существует ровно один состав. */
  audienceId?: number | null
  bellSchemaId?: number | null

  /** Ограничение перебора. Для одного подплана обычно хватает значения по умолчанию. */
  searchNodeLimit?: number | null
}

export interface AutoScheduleV1CreatedItem {
  seriesId: number
  compTermId: number
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  prepodId: number
  prepodName: string
  audienceId: number
  totalHours: number
  lessonsCount: number
  slots: Array<{
    dayOfWeek: number
    pairNumber: number
    roomId: number
    roomName: string
    startWeek: number
    endWeek: number
    skipWeeks: number
    lessonsCount: number
  }>
}

export interface AutoScheduleV1SkippedItem {
  compTermId: number | null
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  reason: string
}

export interface AutoScheduleV1Result {
  success: boolean
  message: string
  audienceId: number | null
  audienceName: string | null
  createdSeriesIds: number[]
  created: AutoScheduleV1CreatedItem[]
  skippedExisting: AutoScheduleV1SkippedItem[]
  skippedMissingPrepodId: AutoScheduleV1SkippedItem[]
  skippedUnsupported: AutoScheduleV1SkippedItem[]
  diagnostics: {
    eligibleLoads: number
    slotNeeds: number
    candidateCount: number
    searchNodes: number
    searchLimitReached: boolean
    resolvedPrepodIds: number
    elapsedMs: number
  }
}

type BellSlot = {
  slotIndex: number
  paraNumId: number
  pairNumber: number
  startTime: string
  endTime: string
  startMinute: number
  endMinute: number
}

type AudienceContext = {
  id: number
  name: string
  studentCount: number
}

type SolverRoom = {
  id: number
  name: string
  capacity: number | null
}

type SlotPattern = {
  patternIndex: number
  startWeekOptions: number[]
  endWeek: number
  skipWeeks: number
  expectedOccurrences: number
  kind: 'weekly' | 'biweekly' | 'limited'
}

type SeriesPlan = {
  load: PlannedLoadWithSeriesItem
  compTermId: number
  prepodId: number
  prepodName: string
  weeksCount: number
  totalHours: number
  patterns: SlotPattern[]
}

type SlotNeed = {
  id: string
  seriesKey: string
  planIndex: number
  pattern: SlotPattern
  classTypeId: number
  prepodId: number
}

type Candidate = {
  needId: string
  planIndex: number
  patternIndex: number
  dayOfWeek: number
  bellSlot: BellSlot
  room: SolverRoom
  startWeek: number
  endWeek: number
  skipWeeks: number
  dates: string[]
  baseScore: number
}

type BusyInterval = {
  date: string
  startMinute: number
  endMinute: number
  teacherIds: Set<number>
  audienceIds: Set<number>
  roomId: number | null
}

type AssignedCandidate = {
  need: SlotNeed
  candidate: Candidate
}

type SolveResult = {
  assignments: AssignedCandidate[] | null
  candidateCount: number
  searchNodes: number
  searchLimitReached: boolean
}

function positiveInt(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

function normalizeTime(value: unknown): string {
  return String(value ?? '').trim().slice(0, 5)
}

function timeToMinutes(value: string): number {
  const [hoursRaw, minutesRaw] = value.split(':')
  const hours = Number(hoursRaw)
  const minutes = Number(minutesRaw)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return hours * 60 + minutes
}

function classTypeName(load: PlannedLoadWithSeriesItem): string {
  const value = String(load.classTypeName ?? '').trim()
  if (value) return value

  switch (load.classTypeId) {
    case 1: return 'Лекция'
    case 2: return 'Семинар'
    case 3: return 'Лабораторная работа'
    case 4: return 'Практикум'
    default: return `Тип ${load.classTypeId}`
  }
}

function skipped(load: PlannedLoadWithSeriesItem, reason: string): AutoScheduleV1SkippedItem {
  return {
    compTermId: load.compTermId ?? null,
    subjectId: load.subjectId,
    subjectName: load.subjectName,
    classTypeId: load.classTypeId,
    classTypeName: classTypeName(load),
    reason
  }
}

function parseDateOnly(value: string): Date {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) throw new Error(`Некорректная дата: ${value}`)
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

function formatDateOnly(value: Date): string {
  const year = value.getUTCFullYear()
  const month = String(value.getUTCMonth() + 1).padStart(2, '0')
  const day = String(value.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addUtcDays(value: Date, days: number): Date {
  const result = new Date(value.getTime())
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function mondayOfWeek(value: Date): Date {
  const mondayIndex = (value.getUTCDay() + 6) % 7
  return addUtcDays(value, -mondayIndex)
}

function dateTimeForSql(date: string, time: string): Date {
  // Повторяет способ создания дат, который уже используется редактором серии.
  return new Date(`${date}T${time}:00`)
}

function localDateKey(value: Date): string {
  const year = value.getFullYear()
  const month = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function localMinute(value: Date): number {
  return value.getHours() * 60 + value.getMinutes()
}

function intervalsOverlap(
  leftStart: number,
  leftEnd: number,
  rightStart: number,
  rightEnd: number
): boolean {
  return leftStart < rightEnd && leftEnd > rightStart
}

function getLoadTotalHours(load: PlannedLoadWithSeriesItem): number {
  const explicit = Number(load.totalHours)
  if (Number.isFinite(explicit) && explicit > 0) return explicit

  const weekly = Number(load.hours)
  const weeks = Number(load.weeksCount)
  if (Number.isFinite(weekly) && weekly > 0 && Number.isFinite(weeks) && weeks > 0) {
    return weekly * weeks
  }

  return 0
}

function buildSlotPatterns(totalHours: number, weeksCount: number): SlotPattern[] {
  if (!Number.isInteger(totalHours) || totalHours <= 0) {
    throw new Error(`Нагрузка должна быть целым положительным числом часов, получено: ${totalHours}`)
  }
  if (totalHours % 2 !== 0) {
    throw new Error(`Нагрузка ${totalHours} ч не делится на стандартную пару из 2 академических часов`)
  }
  if (!Number.isInteger(weeksCount) || weeksCount <= 0) {
    throw new Error(`Некорректное количество недель: ${weeksCount}`)
  }

  const pairOccurrences = totalHours / 2
  const fullWeeklySlots = Math.floor(pairOccurrences / weeksCount)
  const remainder = pairOccurrences - fullWeeklySlots * weeksCount
  const patterns: SlotPattern[] = []

  for (let index = 0; index < fullWeeklySlots; index += 1) {
    patterns.push({
      patternIndex: patterns.length,
      startWeekOptions: [1],
      endWeek: weeksCount,
      skipWeeks: 0,
      expectedOccurrences: weeksCount,
      kind: 'weekly'
    })
  }

  if (remainder > 0) {
    const oddWeekCount = Math.ceil(weeksCount / 2)
    const evenWeekCount = Math.floor(weeksCount / 2)

    if (remainder === oddWeekCount && remainder === evenWeekCount) {
      patterns.push({
        patternIndex: patterns.length,
        startWeekOptions: [1, 2],
        endWeek: weeksCount,
        skipWeeks: 1,
        expectedOccurrences: remainder,
        kind: 'biweekly'
      })
    } else if (remainder === oddWeekCount) {
      patterns.push({
        patternIndex: patterns.length,
        startWeekOptions: [1],
        endWeek: weeksCount,
        skipWeeks: 1,
        expectedOccurrences: remainder,
        kind: 'biweekly'
      })
    } else if (remainder === evenWeekCount) {
      patterns.push({
        patternIndex: patterns.length,
        startWeekOptions: [2],
        endWeek: weeksCount,
        skipWeeks: 1,
        expectedOccurrences: remainder,
        kind: 'biweekly'
      })
    } else {
      // Редкий нестандартный остаток. Он сохраняется точно, без округления часов:
      // одно занятие еженедельно только в первые remainder учебных недель.
      patterns.push({
        patternIndex: patterns.length,
        startWeekOptions: [1],
        endWeek: remainder,
        skipWeeks: 0,
        expectedOccurrences: remainder,
        kind: 'limited'
      })
    }
  }

  return patterns
}

function generatePatternDates(args: {
  termStartDate: string
  termEndDate: string
  dayOfWeek: number
  startWeek: number
  endWeek: number
  skipWeeks: number
}): string[] {
  const termStart = parseDateOnly(args.termStartDate)
  const termEnd = parseDateOnly(args.termEndDate)
  const firstMonday = mondayOfWeek(termStart)
  const result: string[] = []
  const step = Math.max(1, args.skipWeeks + 1)

  for (let week = args.startWeek; week <= args.endWeek; week += step) {
    const date = addUtcDays(firstMonday, (week - 1) * 7 + args.dayOfWeek)
    if (date < termStart || date > termEnd) continue
    result.push(formatDateOnly(date))
  }

  return result
}

async function loadBellSlots(pool: sql.ConnectionPool, bellSchemaId: number): Promise<BellSlot[]> {
  const result = await pool.request()
    .input('bell_schema_id', sql.Int, bellSchemaId)
    .query(`
      SELECT
        x.paraNum_id,
        pair_number = p.Number,
        start_time = CONVERT(char(5), x.startTime, 108),
        end_time = CONVERT(char(5), x.endTime, 108)
      FROM msu_sched.dbo.x_BellSchema_ParaNum x
      JOIN msu_sched.dbo.ParaNum p ON p.id = x.paraNum_id
      WHERE x.bellSchema_id = @bell_schema_id
        AND p.Number BETWEEN 1 AND 6
      ORDER BY p.Number
    `)

  return (result.recordset ?? [])
    .map((row: any) => {
      const pairNumber = Number(row.pair_number)
      const startTime = normalizeTime(row.start_time)
      const endTime = normalizeTime(row.end_time)
      return {
        slotIndex: pairNumber - 1,
        paraNumId: Number(row.paraNum_id),
        pairNumber,
        startTime,
        endTime,
        startMinute: timeToMinutes(startTime),
        endMinute: timeToMinutes(endTime)
      }
    })
    .filter((slot) => (
      Number.isInteger(slot.slotIndex)
      && slot.slotIndex >= 0
      && slot.slotIndex <= 5
      && Number.isInteger(slot.paraNumId)
      && slot.paraNumId > 0
      && slot.startTime
      && slot.endTime
      && slot.endMinute > slot.startMinute
    ))
}

async function resolveAudience(
  pool: sql.ConnectionPool,
  input: Required<Pick<AutoScheduleV1Input, 'facultyId' | 'educPlanId' | 'subPlanId' | 'academicYearStart' | 'kurs' | 'semestr'>> & {
    timetableId: number
    audienceId?: number | null
  }
): Promise<AudienceContext> {
  const requestedAudienceId = positiveInt(input.audienceId)
  const term = (input.kurs - 1) * 2 + input.semestr
  const yearEnter = input.academicYearStart - input.kurs + 1

  const request = pool.request()
    .input('faculty_id', sql.Int, input.facultyId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('educ_plan_id', sql.Int, input.educPlanId)
    .input('sub_plan_id', sql.Int, input.subPlanId)
    .input('num_term', sql.Int, term)
    .input('year_enter', sql.Int, yearEnter)

  if (requestedAudienceId) {
    request.input('audience_id', sql.Int, requestedAudienceId)
  }

  const result = await request.query(`
    SELECT
      a.id,
      a.[Name] AS audience_name,
      a.expected_count,
      actual_member_count = (
        SELECT COUNT(DISTINCT members.student_id)
        FROM (
          SELECT am.student_id
          FROM msu_sched.dbo.AudienceMember am
          WHERE am.audience_id = a.id

          UNION ALL

          SELECT am.student_id
          FROM msu_sched.dbo.AudiencePart ap
          JOIN msu_sched.dbo.AudienceMember am
            ON am.audience_id = ap.child_audience_id
          WHERE ap.parent_audience_id = a.id
        ) members
      ),
      match_score =
          CASE WHEN a.faculty_id = @faculty_id THEN 32 ELSE 0 END
        + CASE WHEN a.timetable_id = @timetable_id THEN 16 ELSE 0 END
        + CASE WHEN EXISTS (
            SELECT 1 FROM msu_sched.dbo.AudiencePlan ap
            WHERE ap.audience_id = a.id AND ap.plan_id = @educ_plan_id
          ) THEN 8 ELSE 0 END
        + CASE WHEN EXISTS (
            SELECT 1 FROM msu_sched.dbo.AudienceSubplan asp
            WHERE asp.audience_id = a.id AND asp.subplan_id = @sub_plan_id
          ) THEN 4 ELSE 0 END
        + CASE WHEN a.num_term = @num_term THEN 2 ELSE 0 END
        + CASE WHEN a.year_enter = @year_enter THEN 1 ELSE 0 END
    FROM msu_sched.dbo.Audience a
    WHERE a.is_active = 1
      ${requestedAudienceId ? 'AND a.id = @audience_id' : `
      AND (a.faculty_id = @faculty_id OR a.faculty_id IS NULL)
      AND (a.timetable_id = @timetable_id OR a.timetable_id IS NULL)
      AND EXISTS (
        SELECT 1 FROM msu_sched.dbo.AudiencePlan ap
        WHERE ap.audience_id = a.id AND ap.plan_id = @educ_plan_id
      )
      AND EXISTS (
        SELECT 1 FROM msu_sched.dbo.AudienceSubplan asp
        WHERE asp.audience_id = a.id AND asp.subplan_id = @sub_plan_id
      )
      AND (a.num_term = @num_term OR a.num_term IS NULL)
      AND (a.year_enter = @year_enter OR a.year_enter IS NULL)
      `}
    ORDER BY match_score DESC, a.id
  `)

  const rows = result.recordset ?? []
  if (rows.length === 0) {
    throw new Error('Для выбранного подплана не найден активный состав слушателей')
  }

  if (!requestedAudienceId && rows.length > 1) {
    const topScore = Number(rows[0]?.match_score)
    const equallySuitable = rows.filter((row: any) => Number(row.match_score) === topScore)
    if (equallySuitable.length > 1) {
      throw new Error(
        `Для контекста найдено несколько одинаково подходящих составов (${equallySuitable.length}). Передайте audienceId явно.`
      )
    }
  }

  const row = rows[0]
  const actualCount = Number(row.actual_member_count)
  const expectedCount = Number(row.expected_count)
  const studentCount = Number.isFinite(actualCount) && actualCount > 0
    ? Math.trunc(actualCount)
    : Number.isFinite(expectedCount) && expectedCount > 0
      ? Math.trunc(expectedCount)
      : 0

  return {
    id: Number(row.id),
    name: String(row.audience_name ?? '').trim() || `Состав #${row.id}`,
    studentCount
  }
}


function makeLoadTeacherKey(load: Pick<PlannedLoadWithSeriesItem, 'compTermId' | 'subjectId' | 'classTypeId'>): string {
  return `${Number(load.compTermId) || 0}|${Number(load.subjectId) || 0}|${Number(load.classTypeId) || 0}`
}

/**
 * В PlanLoadPrepod преподаватель иногда сохранён только строкой prepod_name.
 * Для автозаполнения нужен устойчивый prepod_id, потому что по нему проверяются
 * пересечения занятий. Функция:
 *  1) находит преподавателя в msu_sched.dbo.Prepod по точному нормализованному имени;
 *  2) при отсутствии создаёт запись;
 *  3) записывает найденный/созданный id обратно в PlanLoadPrepod.
 *
 * Заполненные нагрузки сюда не передаются, поэтому их назначения не изменяются.
 */
async function resolveMissingPlanLoadPrepodIds(args: {
  pool: sql.ConnectionPool
  timetableId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  loads: PlannedLoadWithSeriesItem[]
}): Promise<Map<string, number>> {
  const targets = args.loads.filter((load) => (
    load.seriesCount <= 0
    && !positiveInt(load.defaultPrepodId)
    && positiveInt(load.compTermId)
    && positiveInt(load.subjectId)
    && positiveInt(load.classTypeId)
    && String(load.defaultPrepodName ?? '').trim()
  ))

  const resolved = new Map<string, number>()
  if (!targets.length) return resolved

  const transaction = args.pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

  try {
    for (const load of targets) {
      const prepodName = String(load.defaultPrepodName ?? '').trim().replace(/\s+/g, ' ')
      const compTermId = positiveInt(load.compTermId)!
      const subjectId = positiveInt(load.subjectId)!
      const classTypeId = positiveInt(load.classTypeId)!

      const teacherResult = await transaction.request()
        .input('prepod_name', sql.NVarChar(255), prepodName)
        .query(`
          DECLARE @prepod_id INT;

          SELECT TOP (1) @prepod_id = p.id
          FROM msu_sched.dbo.Prepod p WITH (UPDLOCK, HOLDLOCK)
          WHERE LOWER(LTRIM(RTRIM(p.[Name]))) = LOWER(LTRIM(RTRIM(@prepod_name)))
          ORDER BY p.id;

          IF @prepod_id IS NULL
          BEGIN
            SELECT @prepod_id = ISNULL(MAX(p.id), 0) + 1
            FROM msu_sched.dbo.Prepod p WITH (UPDLOCK, HOLDLOCK);

            INSERT INTO msu_sched.dbo.Prepod (id, [Name])
            VALUES (@prepod_id, @prepod_name);
          END
          ELSE
          BEGIN
            UPDATE msu_sched.dbo.Prepod
            SET [Name] = @prepod_name
            WHERE id = @prepod_id
              AND ISNULL([Name], N'') <> @prepod_name;
          END

          SELECT @prepod_id AS prepod_id;
        `)

      const prepodId = positiveInt(teacherResult.recordset?.[0]?.prepod_id)
      if (!prepodId) {
        throw new Error(`Не удалось определить prepod_id для преподавателя «${prepodName}»`)
      }

      await transaction.request()
        .input('faculty_id', sql.Int, args.facultyId)
        .input('timetable_id', sql.Int, args.timetableId)
        .input('educ_plan_id', sql.Int, args.educPlanId)
        .input('sub_plan_id', sql.Int, args.subPlanId)
        .input('comp_term_id', sql.Int, compTermId)
        .input('subject_id', sql.Int, subjectId)
        .input('class_type_id', sql.Int, classTypeId)
        .input('prepod_id', sql.Int, prepodId)
        .input('prepod_name', sql.NVarChar(255), prepodName)
        .query(`
          UPDATE msu_sched.dbo.PlanLoadPrepod
          SET prepod_id = @prepod_id,
              prepod_name = @prepod_name,
              updated_at = SYSUTCDATETIME()
          WHERE faculty_id = @faculty_id
            AND timetable_id = @timetable_id
            AND educ_plan_id = @educ_plan_id
            AND ISNULL(sub_plan_id, 0) = ISNULL(@sub_plan_id, 0)
            AND comp_term_id = @comp_term_id
            AND subject_id = @subject_id
            AND class_type_id = @class_type_id;
        `)

      resolved.set(makeLoadTeacherKey(load), prepodId)
    }

    await transaction.commit()
    return resolved
  } catch (error) {
    await transaction.rollback().catch(() => undefined)
    throw error
  }
}

function roomCapacity(room: RoomOption): number | null {
  const direct = Number(room.capacity)
  if (Number.isFinite(direct) && direct > 0) return Math.trunc(direct)
  const match = String(room.label ?? '').match(/\((\d+)\s+мест/i)
  if (!match) return null
  const parsed = Number(match[1])
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

async function loadSolverRooms(
  pool: sql.ConnectionPool,
  facultyId: number,
  studentCount: number
): Promise<SolverRoom[]> {
  const roomOptions = await getRoomOptions(facultyId)
  const suitable = roomOptions
    .map((room) => ({
      id: Number(room.id),
      name: String(room.value ?? room.label ?? '').trim(),
      capacity: roomCapacity(room)
    }))
    .filter((room) => (
      Number.isFinite(room.id)
      && room.id > 0
      && room.name
      && (room.capacity == null || room.capacity >= studentCount)
    ))
    .sort((left, right) => {
      const leftCapacity = left.capacity ?? Number.MAX_SAFE_INTEGER
      const rightCapacity = right.capacity ?? Number.MAX_SAFE_INTEGER
      return leftCapacity - rightCapacity || left.name.localeCompare(right.name, 'ru')
    })
    .slice(0, MAX_ROOMS_FOR_SOLVER)

  if (!suitable.length) return []

  const request = pool.request()
  const placeholders = suitable.map((room, index) => {
    const parameter = `room_id_${index}`
    request.input(parameter, sql.Int, room.id)
    return `@${parameter}`
  })

  const existingResult = await request.query(`
    SELECT id
    FROM msu_sched.dbo.Room
    WHERE id IN (${placeholders.join(', ')})
  `)
  const existingIds = new Set<number>((existingResult.recordset ?? []).map((row: any) => Number(row.id)))
  return suitable.filter((room) => existingIds.has(room.id))
}

async function loadExistingBusyIntervals(args: {
  pool: sql.ConnectionPool
  termStartDate: string
  termEndDate: string
  teacherIds: number[]
  audienceId: number
  roomIds: number[]
}): Promise<BusyInterval[]> {
  const request = args.pool.request()
    .input('date_from', sql.DateTime, dateTimeForSql(args.termStartDate, '00:00'))
    .input('date_to', sql.DateTime, dateTimeForSql(formatDateOnly(addUtcDays(parseDateOnly(args.termEndDate), 1)), '00:00'))
    .input('audience_id', sql.Int, args.audienceId)

  const teacherParams = args.teacherIds.map((teacherId, index) => {
    const name = `teacher_${index}`
    request.input(name, sql.Int, teacherId)
    return `@${name}`
  })
  const roomParams = args.roomIds.map((roomId, index) => {
    const name = `room_${index}`
    request.input(name, sql.Int, roomId)
    return `@${name}`
  })

  const teacherFilter = teacherParams.length
    ? `(
        sc.prepod_id IN (${teacherParams.join(', ')})
        OR EXISTS (
          SELECT 1
          FROM msu_sched.dbo.x_Schedule_Prepod xp_filter
          WHERE xp_filter.schedule_id = sc.id
            AND xp_filter.prepod_id IN (${teacherParams.join(', ')})
        )
      )`
    : '1 = 0'

  const roomFilter = roomParams.length
    ? `sc.room_id IN (${roomParams.join(', ')})`
    : '1 = 0'

  const result = await request.query(`
    SELECT
      sc.id AS schedule_id,
      sc.prepod_id AS main_prepod_id,
      xp.prepod_id AS linked_prepod_id,
      xa.audience_id,
      sc.room_id,
      sc.startDt,
      sc.endDt
    FROM msu_sched.dbo.Schedule sc
    LEFT JOIN msu_sched.dbo.x_Schedule_Prepod xp ON xp.schedule_id = sc.id
    LEFT JOIN msu_sched.dbo.x_Series_Audience xa ON xa.series_id = sc.series_id
    WHERE sc.startDt < @date_to
      AND sc.endDt > @date_from
      AND (
        ${teacherFilter}
        OR ${roomFilter}
        OR EXISTS (
          SELECT 1
          FROM msu_sched.dbo.x_Series_Audience xa_filter
          WHERE xa_filter.series_id = sc.series_id
            AND xa_filter.audience_id = @audience_id
        )
      )
    ORDER BY sc.id
  `)

  const byScheduleId = new Map<number, BusyInterval>()
  for (const row of result.recordset ?? []) {
    const scheduleId = Number(row.schedule_id)
    const start = row.startDt instanceof Date ? row.startDt : new Date(row.startDt)
    const end = row.endDt instanceof Date ? row.endDt : new Date(row.endDt)
    if (!Number.isFinite(scheduleId) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue

    let interval = byScheduleId.get(scheduleId)
    if (!interval) {
      interval = {
        date: localDateKey(start),
        startMinute: localMinute(start),
        endMinute: localMinute(end),
        teacherIds: new Set<number>(),
        audienceIds: new Set<number>(),
        roomId: positiveInt(row.room_id)
      }
      byScheduleId.set(scheduleId, interval)
    }

    const mainTeacherId = positiveInt(row.main_prepod_id)
    const linkedTeacherId = positiveInt(row.linked_prepod_id)
    const linkedAudienceId = positiveInt(row.audience_id)
    if (mainTeacherId) interval.teacherIds.add(mainTeacherId)
    if (linkedTeacherId) interval.teacherIds.add(linkedTeacherId)
    if (linkedAudienceId) interval.audienceIds.add(linkedAudienceId)
  }

  return Array.from(byScheduleId.values())
}

function candidateConflictsWithBusy(
  candidate: Candidate,
  need: SlotNeed,
  audienceId: number,
  busyIntervals: BusyInterval[]
): boolean {
  for (const date of candidate.dates) {
    for (const busy of busyIntervals) {
      if (busy.date !== date) continue
      if (!intervalsOverlap(
        candidate.bellSlot.startMinute,
        candidate.bellSlot.endMinute,
        busy.startMinute,
        busy.endMinute
      )) continue

      if (busy.teacherIds.has(need.prepodId)) return true
      if (busy.audienceIds.has(audienceId)) return true
      if (busy.roomId === candidate.room.id) return true
    }
  }

  return false
}

function candidatesConflict(left: AssignedCandidate, right: AssignedCandidate): boolean {
  const leftCandidate = left.candidate
  const rightCandidate = right.candidate
  const sharedDate = leftCandidate.dates.some((date) => rightCandidate.dates.includes(date))
  if (!sharedDate) return false

  if (!intervalsOverlap(
    leftCandidate.bellSlot.startMinute,
    leftCandidate.bellSlot.endMinute,
    rightCandidate.bellSlot.startMinute,
    rightCandidate.bellSlot.endMinute
  )) return false

  // В v1 все нагрузки относятся к одному составу, поэтому любое пересечение времени запрещено.
  return true
}

function candidateBaseScore(dayOfWeek: number, pairNumber: number, room: SolverRoom, studentCount: number): number {
  let score = 0
  if (dayOfWeek === 5) score += 500
  if (pairNumber === 6) score += 220
  else if (pairNumber === 5) score += 70
  else if (pairNumber === 4) score += 20

  if (room.capacity != null) {
    score += Math.max(0, room.capacity - studentCount)
  } else {
    score += 100
  }

  return score
}

function relationScore(
  need: SlotNeed,
  candidate: Candidate,
  assigned: AssignedCandidate[]
): number {
  let score = 0
  const sameSeries = assigned.filter((item) => item.need.seriesKey === need.seriesKey)
  const dayLoad = assigned.filter((item) => item.candidate.dayOfWeek === candidate.dayOfWeek).length
  score += dayLoad * 4

  for (const existing of sameSeries) {
    const other = existing.candidate
    const sameDay = other.dayOfWeek === candidate.dayOfWeek
    const pairDistance = Math.abs(other.bellSlot.pairNumber - candidate.bellSlot.pairNumber)

    if (need.classTypeId === 3 || need.classTypeId === 4) {
      // Лабораторные и практикумы желательно ставить блоком по две пары.
      if (sameDay && pairDistance === 1) score += 0
      else if (sameDay) score += 25
      else score += 15
    } else {
      // Лекции и семинары лучше разносить по дням.
      if (sameDay) score += 90
    }

    if (other.room.id !== candidate.room.id) score += 5
  }

  return score
}

function buildCandidates(args: {
  slotNeeds: SlotNeed[]
  seriesPlans: SeriesPlan[]
  bellSlots: BellSlot[]
  rooms: SolverRoom[]
  audience: AudienceContext
  termStartDate: string
  termEndDate: string
  existingBusy: BusyInterval[]
}): Map<string, Candidate[]> {
  const result = new Map<string, Candidate[]>()

  for (const need of args.slotNeeds) {
    const candidates: Candidate[] = []

    for (const startWeek of need.pattern.startWeekOptions) {
      for (let dayOfWeek = 0; dayOfWeek <= 5; dayOfWeek += 1) {
        for (const bellSlot of args.bellSlots) {
          const dates = generatePatternDates({
            termStartDate: args.termStartDate,
            termEndDate: args.termEndDate,
            dayOfWeek,
            startWeek,
            endWeek: need.pattern.endWeek,
            skipWeeks: need.pattern.skipWeeks
          })

          if (dates.length !== need.pattern.expectedOccurrences) continue

          let roomAlternatives = 0
          for (const room of args.rooms) {
            const candidate: Candidate = {
              needId: need.id,
              planIndex: need.planIndex,
              patternIndex: need.pattern.patternIndex,
              dayOfWeek,
              bellSlot,
              room,
              startWeek,
              endWeek: need.pattern.endWeek,
              skipWeeks: need.pattern.skipWeeks,
              dates,
              baseScore: candidateBaseScore(dayOfWeek, bellSlot.pairNumber, room, args.audience.studentCount)
            }

            if (candidateConflictsWithBusy(candidate, need, args.audience.id, args.existingBusy)) continue
            candidates.push(candidate)
            roomAlternatives += 1
            if (roomAlternatives >= MAX_ROOM_ALTERNATIVES_PER_TIME) break
          }
        }
      }
    }

    candidates.sort((left, right) => (
      left.baseScore - right.baseScore
      || left.dayOfWeek - right.dayOfWeek
      || left.bellSlot.pairNumber - right.bellSlot.pairNumber
      || left.room.id - right.room.id
    ))
    result.set(need.id, candidates)
  }

  return result
}

function solveAssignments(args: {
  slotNeeds: SlotNeed[]
  candidatesByNeed: Map<string, Candidate[]>
  nodeLimit: number
}): SolveResult {
  let searchNodes = 0
  let searchLimitReached = false
  let bestScore = Number.POSITIVE_INFINITY
  let bestAssignments: AssignedCandidate[] | null = null
  const assigned: AssignedCandidate[] = []
  const assignedNeedIds = new Set<string>()

  const candidateCount = Array.from(args.candidatesByNeed.values())
    .reduce((sum, candidates) => sum + candidates.length, 0)

  const isCompatible = (need: SlotNeed, candidate: Candidate): boolean => {
    for (const existing of assigned) {
      if (existing.need.id === need.id) return false
      if (candidatesConflict({ need, candidate }, existing)) return false
    }
    return true
  }

  const search = (currentScore: number): void => {
    if (searchNodes >= args.nodeLimit) {
      searchLimitReached = true
      return
    }
    searchNodes += 1

    if (assigned.length === args.slotNeeds.length) {
      if (currentScore < bestScore) {
        bestScore = currentScore
        bestAssignments = assigned.map((item) => ({ need: item.need, candidate: item.candidate }))
      }
      return
    }

    if (currentScore >= bestScore) return

    let selectedNeed: SlotNeed | null = null
    let selectedCandidates: Candidate[] = []

    for (const need of args.slotNeeds) {
      if (assignedNeedIds.has(need.id)) continue
      const feasible = (args.candidatesByNeed.get(need.id) ?? [])
        .filter((candidate) => isCompatible(need, candidate))
        .sort((left, right) => (
          left.baseScore + relationScore(need, left, assigned)
          - right.baseScore - relationScore(need, right, assigned)
        ))

      if (feasible.length === 0) return
      if (!selectedNeed || feasible.length < selectedCandidates.length) {
        selectedNeed = need
        selectedCandidates = feasible
      }
    }

    if (!selectedNeed) return

    assignedNeedIds.add(selectedNeed.id)
    for (const candidate of selectedCandidates) {
      const extraScore = candidate.baseScore + relationScore(selectedNeed, candidate, assigned)
      assigned.push({ need: selectedNeed, candidate })
      search(currentScore + extraScore)
      assigned.pop()
      if (searchLimitReached && bestAssignments) break
    }
    assignedNeedIds.delete(selectedNeed.id)
  }

  search(0)

  return {
    assignments: bestAssignments,
    candidateCount,
    searchNodes,
    searchLimitReached
  }
}

async function createSeriesInTransaction(args: {
  transaction: sql.Transaction
  input: Required<Pick<AutoScheduleV1Input,
    'facultyId' | 'educPlanId' | 'subPlanId' | 'academicYearStart' | 'kurs' | 'semestr'>> & {
      timetableId: number
      formEducId: number | null
      typeBusinessId: number
      bellSchemaId: number
    }
  audience: AudienceContext
  plan: SeriesPlan
  assignments: AssignedCandidate[]
  termStartDate: string
  termEndDate: string
}): Promise<AutoScheduleV1CreatedItem> {
  const load = args.plan.load
  const prepodJson = JSON.stringify([{ id: args.plan.prepodId, name: args.plan.prepodName }])
  const prepodIdsJson = JSON.stringify([args.plan.prepodId])
  const seriesName = `${load.subjectName} - ${classTypeName(load)}`

  const createResult = await args.transaction.request()
    .input('Name', sql.NVarChar(200), seriesName)
    .input('Description', sql.NVarChar(sql.MAX), `Автоматическое заполнение v1. CompTerm ID: ${args.plan.compTermId}`)
    .input('TypeBusiness', sql.Int, args.input.typeBusinessId)
    .input('Kurs', sql.Int, args.input.kurs)
    .input('Educ_Year', sql.Int, args.input.academicYearStart)
    .input('subject_id', sql.Int, load.subjectId)
    .input('prepod_id', sql.Int, args.plan.prepodId)
    .input('classType_id', sql.Int, load.classTypeId)
    .input('hoursLoad', sql.Int, args.plan.totalHours)
    .input('timetable_id', sql.Int, args.input.timetableId)
    .input('educplan_id', sql.Int, args.input.educPlanId)
    .input('prepod_ids_json', sql.NVarChar(sql.MAX), prepodIdsJson)
    .input('prepods_json', sql.NVarChar(sql.MAX), prepodJson)
    .input('facultet_id', sql.Int, args.input.facultyId)
    .query(`
      EXEC msu_sched.dbo.SaveSeriesTemplate
        @Name = @Name,
        @TypeBusiness = @TypeBusiness,
        @Kurs = @Kurs,
        @Educ_Year = @Educ_Year,
        @subject_id = @subject_id,
        @prepod_id = @prepod_id,
        @classType_id = @classType_id,
        @hoursLoad = @hoursLoad,
        @Description = @Description,
        @timetable_id = @timetable_id,
        @educplan_id = @educplan_id,
        @prepod_ids_json = @prepod_ids_json,
        @prepods_json = @prepods_json,
        @facultet_id = @facultet_id
    `)

  const seriesId = positiveInt(createResult.recordset?.[0]?.series_id)
  if (!seriesId) {
    throw new Error(`Не удалось создать занятие для нагрузки «${load.subjectName}»`)
  }

  await args.transaction.request()
    .input('series_id', sql.Int, seriesId)
    .input('subplan_id', sql.Int, args.input.subPlanId)
    .input('kurs', sql.Int, args.input.kurs)
    .input('type_business_id', sql.Int, args.input.typeBusinessId)
    .input('form_educ_id', sql.Int, args.input.formEducId)
    .input('educ_year_start', sql.Int, args.input.academicYearStart)
    .query(`
      IF COL_LENGTH(N'msu_sched.dbo.Series', N'subplan_id') IS NOT NULL
        EXEC sp_executesql N'UPDATE msu_sched.dbo.Series SET subplan_id = @value WHERE id = @id',
          N'@value INT, @id INT', @value = @subplan_id, @id = @series_id;

      IF COL_LENGTH(N'msu_sched.dbo.Series', N'kurs') IS NOT NULL
        EXEC sp_executesql N'UPDATE msu_sched.dbo.Series SET kurs = @value WHERE id = @id',
          N'@value INT, @id INT', @value = @kurs, @id = @series_id;

      IF COL_LENGTH(N'msu_sched.dbo.Series', N'type_business_id') IS NOT NULL
        EXEC sp_executesql N'UPDATE msu_sched.dbo.Series SET type_business_id = @value WHERE id = @id',
          N'@value INT, @id INT', @value = @type_business_id, @id = @series_id;

      IF COL_LENGTH(N'msu_sched.dbo.Series', N'form_educ_id') IS NOT NULL
        EXEC sp_executesql N'UPDATE msu_sched.dbo.Series SET form_educ_id = @value WHERE id = @id',
          N'@value INT, @id INT', @value = @form_educ_id, @id = @series_id;

      IF COL_LENGTH(N'msu_sched.dbo.Series', N'educ_year_start') IS NOT NULL
        EXEC sp_executesql N'UPDATE msu_sched.dbo.Series SET educ_year_start = @value WHERE id = @id',
          N'@value INT, @id INT', @value = @educ_year_start, @id = @series_id;
    `)

  const orderedAssignments = [...args.assignments].sort((left, right) => (
    left.candidate.dayOfWeek - right.candidate.dayOfWeek
    || left.candidate.bellSlot.pairNumber - right.candidate.bellSlot.pairNumber
    || left.candidate.startWeek - right.candidate.startWeek
  ))

  const templateSlots: SeriesTemplateSlot[] = orderedAssignments.map(({ candidate }) => ({
    day: candidate.dayOfWeek,
    slot: candidate.bellSlot.slotIndex,
    paraNumId: candidate.bellSlot.paraNumId,
    paraNum: candidate.bellSlot.pairNumber,
    timeOverride: false,
    startTime: candidate.bellSlot.startTime,
    endTime: candidate.bellSlot.endTime,
    auditoriya: candidate.room.name,
    roomId: candidate.room.id,
    startWeek: candidate.startWeek,
    endWeek: candidate.endWeek,
    skipWeeks: candidate.skipWeeks,
    comment: 'Автоматическое заполнение v1'
  }))

  const template: SeriesTemplateData = {
    weeksCount: args.plan.weeksCount,
    startDate: args.termStartDate,
    endDate: args.termEndDate,
    bellScheduleId: args.input.bellSchemaId,
    startWeek: 1,
    skipWeeks: 0,
    weekParity: 'all',
    slots: templateSlots,
    groups: [],
    groupIds: [],
    facultetId: args.input.facultyId,
    kursNumber: args.input.kurs
  }

  await syncSeriesTemplate(args.transaction, { seriesId, template })
  await upsertSeriesPlanLoadLink(args.transaction, {
    seriesId,
    timetableId: args.input.timetableId,
    facultyId: args.input.facultyId,
    educPlanId: args.input.educPlanId,
    subPlanId: args.input.subPlanId,
    compTermId: args.plan.compTermId,
    subjectId: load.subjectId,
    classTypeId: load.classTypeId,
    yearEnter: args.input.academicYearStart - args.input.kurs + 1,
    numTerm: (args.input.kurs - 1) * 2 + args.input.semestr,
    hoursPerWeek: load.hours,
    weeksCount: args.plan.weeksCount,
    audienceId: args.audience.id
  })
  await syncSeriesAudiencesFromPlanLoads(args.transaction, seriesId)

  let lessonsCount = 0
  for (const { candidate } of orderedAssignments) {
    for (const date of candidate.dates) {
      const scheduleResult = await args.transaction.request()
        .input('series_id', sql.Int, seriesId)
        .input('prepod_id', sql.Int, args.plan.prepodId)
        .input('classType_id', sql.Int, load.classTypeId)
        .input('room_id', sql.Int, candidate.room.id)
        .input('room_name', sql.NVarChar(200), candidate.room.name)
        .input('paraNum', sql.Int, candidate.bellSlot.pairNumber)
        .input('startDt', sql.DateTime, dateTimeForSql(date, candidate.bellSlot.startTime))
        .input('endDt', sql.DateTime, dateTimeForSql(date, candidate.bellSlot.endTime))
        .query(`
          INSERT INTO msu_sched.dbo.Schedule
            (series_id, prepod_id, classType_id, room_id, room_name, paraNum, startDt, endDt)
          OUTPUT INSERTED.id AS schedule_id
          VALUES
            (@series_id, @prepod_id, @classType_id, @room_id, @room_name, @paraNum, @startDt, @endDt)
        `)

      const scheduleId = positiveInt(scheduleResult.recordset?.[0]?.schedule_id)
      if (!scheduleId) {
        throw new Error(`Не удалось создать проведение занятия #${seriesId}`)
      }

      await args.transaction.request()
        .input('schedule_id', sql.Int, scheduleId)
        .input('prepod_id', sql.Int, args.plan.prepodId)
        .query(`
          IF OBJECT_ID(N'msu_sched.dbo.x_Schedule_Prepod', N'U') IS NOT NULL
          BEGIN
            INSERT INTO msu_sched.dbo.x_Schedule_Prepod (schedule_id, prepod_id)
            SELECT @schedule_id, @prepod_id
            WHERE NOT EXISTS (
              SELECT 1
              FROM msu_sched.dbo.x_Schedule_Prepod x
              WHERE x.schedule_id = @schedule_id
                AND x.prepod_id = @prepod_id
            );
          END
        `)

      lessonsCount += 1
    }
  }

  const expectedLessonsCount = args.plan.totalHours / 2
  if (lessonsCount !== expectedLessonsCount) {
    throw new Error(
      `Внутренняя ошибка для «${load.subjectName}»: создано ${lessonsCount} занятий, ожидалось ${expectedLessonsCount}`
    )
  }

  return {
    seriesId,
    compTermId: args.plan.compTermId,
    subjectId: load.subjectId,
    subjectName: load.subjectName,
    classTypeId: load.classTypeId,
    classTypeName: classTypeName(load),
    prepodId: args.plan.prepodId,
    prepodName: args.plan.prepodName,
    audienceId: args.audience.id,
    totalHours: args.plan.totalHours,
    lessonsCount,
    slots: orderedAssignments.map(({ candidate }) => ({
      dayOfWeek: candidate.dayOfWeek,
      pairNumber: candidate.bellSlot.pairNumber,
      roomId: candidate.room.id,
      roomName: candidate.room.name,
      startWeek: candidate.startWeek,
      endWeek: candidate.endWeek,
      skipWeeks: candidate.skipWeeks,
      lessonsCount: candidate.dates.length
    }))
  }
}

async function executeAutoScheduleV1(input: AutoScheduleV1Input): Promise<AutoScheduleV1Result> {
  const startedAt = performance.now()
  const timetableId = positiveInt(input.timetableId ?? input.scheduleId)
  const facultyId = positiveInt(input.facultyId)
  const educPlanId = positiveInt(input.educPlanId)
  const subPlanId = positiveInt(input.subPlanId)
  const academicYearStart = positiveInt(input.academicYearStart)
  const kurs = positiveInt(input.kurs)
  const semestr = positiveInt(input.semestr)
  const formEducId = positiveInt(input.formEducId)
  const typeBusinessId = positiveInt(input.typeBusinessId) ?? 1
  const bellSchemaId = positiveInt(input.bellSchemaId) ?? DEFAULT_BELL_SCHEMA_ID
  const searchNodeLimit = positiveInt(input.searchNodeLimit) ?? DEFAULT_SEARCH_NODE_LIMIT

  const emptyResult = (message: string): AutoScheduleV1Result => ({
    success: false,
    message,
    audienceId: null,
    audienceName: null,
    createdSeriesIds: [],
    created: [],
    skippedExisting: [],
    skippedMissingPrepodId: [],
    skippedUnsupported: [],
    diagnostics: {
      eligibleLoads: 0,
      slotNeeds: 0,
      candidateCount: 0,
      searchNodes: 0,
      searchLimitReached: false,
      resolvedPrepodIds: 0,
      elapsedMs: Math.round(performance.now() - startedAt)
    }
  })

  if (!timetableId || !facultyId || !educPlanId || !subPlanId || !academicYearStart || !kurs || !semestr) {
    return emptyResult('Не передан полный контекст расписания, плана, подплана, курса и семестра')
  }
  if (semestr !== 1 && semestr !== 2) {
    return emptyResult(`Поддерживаются семестры 1 и 2, получено: ${semestr}`)
  }

  const pageData = await loadSeriesPageData({
    scheduleId: timetableId,
    facultyId,
    educPlanId,
    subPlanId,
    academicYearStart,
    kurs,
    semestr,
    formEducId,
    typeBusinessId,
    includeSeriesDisplayDetails: false
  })

  const pool = await getDbPool()
  const resolvedPrepodIds = await resolveMissingPlanLoadPrepodIds({
    pool,
    timetableId,
    facultyId,
    educPlanId,
    subPlanId,
    loads: pageData.plannedLoads ?? []
  })

  const skippedExisting: AutoScheduleV1SkippedItem[] = []
  const skippedMissingPrepodId: AutoScheduleV1SkippedItem[] = []
  const skippedUnsupported: AutoScheduleV1SkippedItem[] = []
  const seriesPlans: SeriesPlan[] = []

  for (const load of pageData.plannedLoads ?? []) {
    // Важное правило v1: если у нагрузки есть хотя бы одна серия, она полностью исключается
    // из автоматического заполнения. Частичные и ручные серии не редактируются и не дополняются.
    if (load.seriesCount > 0) {
      skippedExisting.push(skipped(load, `У нагрузки уже есть занятий: ${load.seriesCount}`))
      continue
    }

    // Малочисленный подплан нельзя автоматически превращать в отдельную серию,
    // если для этой же стабильной дисциплины уже есть совместимая серия плана.
    // Присоединение выполняется отдельно после проверки конфликтов и вместимости.
    if ((load.studentCount ?? 0) <= 3 && load.compatibleSeriesCount > 0) {
      skippedUnsupported.push(skipped(
        load,
        `Найдены совместимые общие занятия: ${load.compatibleSeriesCount}. Сначала выберите общее занятие в строке нагрузки`
      ))
      continue
    }

    if (!load.isSchedulable) {
      skippedUnsupported.push(skipped(load, 'Обобщённая, заменяемая или выбираемая дисциплина'))
      continue
    }

    const compTermId = positiveInt(load.compTermId)
    if (!compTermId) {
      skippedUnsupported.push(skipped(load, 'Не указан CompTerm ID'))
      continue
    }

    const prepodId = positiveInt(load.defaultPrepodId) ?? resolvedPrepodIds.get(makeLoadTeacherKey(load)) ?? null
    const prepodName = String(load.defaultPrepodName ?? '').trim()
    if (!prepodId) {
      skippedMissingPrepodId.push(skipped(
        load,
        prepodName
          ? `Для преподавателя «${prepodName}» в PlanLoadPrepod не заполнен prepod_id`
          : 'В PlanLoadPrepod не назначен преподаватель с prepod_id'
      ))
      continue
    }

    const weeksCount = positiveInt(load.weeksCount)
    const totalHours = getLoadTotalHours(load)
    if (!weeksCount || totalHours <= 0) {
      skippedUnsupported.push(skipped(load, 'Не определены недели или общий объём часов'))
      continue
    }

    try {
      const patterns = buildSlotPatterns(totalHours, weeksCount)
      if (!patterns.length) {
        skippedUnsupported.push(skipped(load, 'Нагрузка не породила ни одного занятия'))
        continue
      }

      seriesPlans.push({
        load,
        compTermId,
        prepodId,
        prepodName: prepodName || `Преподаватель #${prepodId}`,
        weeksCount,
        totalHours,
        patterns
      })
    } catch (error) {
      skippedUnsupported.push(skipped(
        load,
        error instanceof Error ? error.message : 'Неподдерживаемая схема нагрузки'
      ))
    }
  }

  if (!seriesPlans.length) {
    return {
      ...emptyResult('Нет незаполненных нагрузок, пригодных для автоматического создания занятий'),
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported
    }
  }

  const audience = await resolveAudience(pool, {
    timetableId,
    facultyId,
    educPlanId,
    subPlanId,
    academicYearStart,
    kurs,
    semestr,
    audienceId: input.audienceId
  })

  const term = (kurs - 1) * 2 + semestr
  const termDates = await getTermDates({
    planId: educPlanId,
    yearStudy: academicYearStart,
    term
  })
  if (!termDates.success) {
    return {
      ...emptyResult(`Не удалось получить даты теоретического обучения: ${termDates.message}`),
      audienceId: audience.id,
      audienceName: audience.name,
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported
    }
  }

  const bellSlots = await loadBellSlots(pool, bellSchemaId)
  if (!bellSlots.length) {
    return {
      ...emptyResult(`В схеме звонков #${bellSchemaId} не найдено пар`),
      audienceId: audience.id,
      audienceName: audience.name,
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported
    }
  }

  const rooms = await loadSolverRooms(pool, facultyId, audience.studentCount)
  if (!rooms.length) {
    return {
      ...emptyResult(
        `Не найдено аудиторий факультета, существующих в msu_sched.dbo.Room и вмещающих ${audience.studentCount} студентов`
      ),
      audienceId: audience.id,
      audienceName: audience.name,
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported
    }
  }

  const slotNeeds: SlotNeed[] = seriesPlans.flatMap((plan, planIndex) => (
    plan.patterns.map((pattern) => ({
      id: `${plan.compTermId}|${plan.load.subjectId}|${plan.load.classTypeId}|${pattern.patternIndex}`,
      seriesKey: `${plan.compTermId}|${plan.load.subjectId}|${plan.load.classTypeId}`,
      planIndex,
      pattern,
      classTypeId: plan.load.classTypeId,
      prepodId: plan.prepodId
    }))
  ))

  const existingBusy = await loadExistingBusyIntervals({
    pool,
    termStartDate: termDates.startDate,
    termEndDate: termDates.endDate,
    teacherIds: Array.from(new Set(seriesPlans.map((plan) => plan.prepodId))),
    audienceId: audience.id,
    roomIds: rooms.map((room) => room.id)
  })

  const candidatesByNeed = buildCandidates({
    slotNeeds,
    seriesPlans,
    bellSlots,
    rooms,
    audience,
    termStartDate: termDates.startDate,
    termEndDate: termDates.endDate,
    existingBusy
  })

  const needsWithoutCandidates = slotNeeds.filter((need) => !(candidatesByNeed.get(need.id)?.length))
  if (needsWithoutCandidates.length) {
    const descriptions = needsWithoutCandidates.map((need) => {
      const plan = seriesPlans[need.planIndex]
      return `${plan.load.subjectName} / ${classTypeName(plan.load)} / преподаватель ${plan.prepodName}`
    })
    return {
      success: false,
      message: `Для ${needsWithoutCandidates.length} шаблонов не найдено ни одного свободного слота: ${descriptions.join('; ')}`,
      audienceId: audience.id,
      audienceName: audience.name,
      createdSeriesIds: [],
      created: [],
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported,
      diagnostics: {
        eligibleLoads: seriesPlans.length,
        slotNeeds: slotNeeds.length,
        candidateCount: Array.from(candidatesByNeed.values()).reduce((sum, values) => sum + values.length, 0),
        searchNodes: 0,
        searchLimitReached: false,
        resolvedPrepodIds: resolvedPrepodIds.size,
        elapsedMs: Math.round(performance.now() - startedAt)
      }
    }
  }

  const solved = solveAssignments({
    slotNeeds,
    candidatesByNeed,
    nodeLimit: searchNodeLimit
  })

  if (!solved.assignments) {
    return {
      success: false,
      message: solved.searchLimitReached
        ? `Не удалось найти совместимое расписание за ${searchNodeLimit} шагов перебора`
        : 'Не существует совместимого размещения всех незаполненных нагрузок',
      audienceId: audience.id,
      audienceName: audience.name,
      createdSeriesIds: [],
      created: [],
      skippedExisting,
      skippedMissingPrepodId,
      skippedUnsupported,
      diagnostics: {
        eligibleLoads: seriesPlans.length,
        slotNeeds: slotNeeds.length,
        candidateCount: solved.candidateCount,
        searchNodes: solved.searchNodes,
        searchLimitReached: solved.searchLimitReached,
        resolvedPrepodIds: resolvedPrepodIds.size,
        elapsedMs: Math.round(performance.now() - startedAt)
      }
    }
  }

  const assignmentsByPlan = new Map<number, AssignedCandidate[]>()
  for (const assignment of solved.assignments) {
    const current = assignmentsByPlan.get(assignment.need.planIndex) ?? []
    current.push(assignment)
    assignmentsByPlan.set(assignment.need.planIndex, current)
  }

  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  const created: AutoScheduleV1CreatedItem[] = []

  try {
    const validationLoads = seriesPlans.map((plan) => ({
      nfirm: facultyId,
      subPlanId,
      compTermId: plan.compTermId,
      subjectId: plan.load.subjectId,
      classTypeId: plan.load.classTypeId,
      yearEnter: academicYearStart - kurs + 1,
      numTerm: (kurs - 1) * 2 + semestr,
      hoursPerWeek: plan.load.hours,
      weeksCount: plan.weeksCount,
      specialTreatmentId: plan.load.specialTreatmentId,
      audienceId: audience.id
    }))
    const planLoadsValidationError = await validatePlanLoadsForScheduling(transaction, {
      educPlanId,
      planLoads: validationLoads
    })
    if (planLoadsValidationError) throw new Error(planLoadsValidationError)
    const assignmentsValidationError = await validatePlanLoadAudienceAssignments(transaction, {
      educPlanId,
      planLoads: validationLoads
    })
    if (assignmentsValidationError) throw new Error(assignmentsValidationError)

    for (let planIndex = 0; planIndex < seriesPlans.length; planIndex += 1) {
      const plan = seriesPlans[planIndex]
      const assignments = assignmentsByPlan.get(planIndex) ?? []
      if (assignments.length !== plan.patterns.length) {
        throw new Error(`Для «${plan.load.subjectName}» назначено не все требуемые шаблоны`)
      }

      const createdItem = await createSeriesInTransaction({
        transaction,
        input: {
          timetableId,
          facultyId,
          educPlanId,
          subPlanId,
          academicYearStart,
          kurs,
          semestr,
          formEducId,
          typeBusinessId,
          bellSchemaId
        },
        audience,
        plan,
        assignments,
        termStartDate: termDates.startDate,
        termEndDate: termDates.endDate
      })
      created.push(createdItem)
    }

    await transaction.commit()
  } catch (error) {
    await transaction.rollback().catch(() => undefined)
    throw error
  }

  const skippedCount = skippedExisting.length + skippedMissingPrepodId.length + skippedUnsupported.length
  return {
    success: true,
    message: [
      `Создано занятий: ${created.length}`,
      `создано занятий: ${created.reduce((sum, item) => sum + item.lessonsCount, 0)}`,
      skippedCount ? `пропущено нагрузок: ${skippedCount}` : null,
      skippedMissingPrepodId.length
        ? `без prepod_id: ${skippedMissingPrepodId.length}`
        : null
    ].filter(Boolean).join('; '),
    audienceId: audience.id,
    audienceName: audience.name,
    createdSeriesIds: created.map((item) => item.seriesId),
    created,
    skippedExisting,
    skippedMissingPrepodId,
    skippedUnsupported,
    diagnostics: {
      eligibleLoads: seriesPlans.length,
      slotNeeds: slotNeeds.length,
      candidateCount: solved.candidateCount,
      searchNodes: solved.searchNodes,
      searchLimitReached: solved.searchLimitReached,
      resolvedPrepodIds: resolvedPrepodIds.size,
      elapsedMs: Math.round(performance.now() - startedAt)
    }
  }
}

/** Основное имя, которое удобно импортировать в server action кнопки. */
export async function autoFillScheduleV1(input: AutoScheduleV1Input): Promise<AutoScheduleV1Result> {
  try {
    return await executeAutoScheduleV1(input)
  } catch (error) {
    console.error('[autoFillScheduleV1] error', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось автоматически заполнить расписание',
      audienceId: null,
      audienceName: null,
      createdSeriesIds: [],
      created: [],
      skippedExisting: [],
      skippedMissingPrepodId: [],
      skippedUnsupported: [],
      diagnostics: {
        eligibleLoads: 0,
        slotNeeds: 0,
        candidateCount: 0,
        searchNodes: 0,
        searchLimitReached: false,
        resolvedPrepodIds: 0,
        elapsedMs: 0
      }
    }
  }
}

/** Совместимое дополнительное имя экспорта. */
export async function runAutoScheduleV1(input: AutoScheduleV1Input): Promise<AutoScheduleV1Result> {
  return autoFillScheduleV1(input)
}

export default async function autoScheduleV1(input: AutoScheduleV1Input): Promise<AutoScheduleV1Result> {
  return autoFillScheduleV1(input)
}
