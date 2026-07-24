'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import sql from 'mssql'

import { getMsuSchedDbPool } from '@/lib/db'
import { loadPlanFlows } from '@/lib/load-plan-flows'
import {
  buildScheduleBoardUnassignedItems,
  type ScheduleBoardUnassignedItem
} from '@/lib/schedule-board-unassigned'
import type {
  ScheduleBoardAudience,
  ScheduleBoardData,
  ScheduleBoardEvent,
  ScheduleBoardFilters,
  ScheduleBoardPeriod,
  ScheduleBoardTimeSlot
} from './types'

let fetchScheduleBoardSql: Promise<string> | null = null
const fetchScheduleBoardSqlPath = path.join(process.cwd(), 'sql', 'fetch_schedule_board.sql')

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
  if (!value) return null
  if (typeof value === 'string') {
    const match = value.match(/^\d{4}-\d{2}-\d{2}/)
    if (match) return match[0]
  }
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

type UnassignedLoadResult = {
  items: ScheduleBoardUnassignedItem[]
  contextAvailable: boolean
  error: string | null
}

async function loadUnassignedItems(
  filters: ScheduleBoardFilters,
  facultyId: number,
  timetableId: number,
  semester: 1 | 2 | null
): Promise<UnassignedLoadResult> {
  const educPlanId = positiveInteger(filters.educPlanId)
  const academicYearStart = positiveInteger(filters.academicYearStart)
  const course = positiveInteger(filters.course)
  if (!educPlanId || !academicYearStart || !course || !semester) {
    return { items: [], contextAvailable: false, error: null }
  }

  try {
    const flows = await loadPlanFlows({
      timetableId,
      timetableName: String(filters.timetableName ?? '').trim() || `Расписание #${timetableId}`,
      facultyId,
      facultyName: String(filters.facultyName ?? '').trim() || null,
      educPlanId,
      academicYearStart,
      kurs: course,
      semestr: semester
    })
    return {
      items: buildScheduleBoardUnassignedItems(flows.clusters.flatMap((cluster) => cluster.loads)),
      contextAvailable: true,
      error: null
    }
  } catch (error) {
    console.error('[loadScheduleBoard] Failed to load unassigned plan loads', error)
    return {
      items: [],
      contextAvailable: true,
      error: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

export async function loadScheduleBoard(filters: ScheduleBoardFilters): Promise<ScheduleBoardData> {
  const facultyId = positiveInteger(filters.facultyId)
  if (!facultyId) throw new Error('Для загрузки шахматки необходимо выбрать факультет')
  const timetableId = positiveInteger(filters.timetableId)
  if (!timetableId) throw new Error('Для загрузки шахматки необходимо выбрать расписание')

  const week = filters.week == null ? null : positiveInteger(filters.week)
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

  const [query, unassigned] = await Promise.all([
    request.query(await getFetchScheduleBoardSql()),
    loadUnassignedItems(filters, facultyId, timetableId, semester)
  ])
  const recordsets: Array<Array<Record<string, unknown>>> = Array.isArray(query.recordsets)
    ? query.recordsets as Array<Array<Record<string, unknown>>>
    : []
  const selectionRow = recordsets[0]?.[0] as Record<string, unknown> | undefined
  const periodRows = recordsets[1] ?? []
  const timeRows = recordsets[2] ?? []
  const eventRows = recordsets[3] ?? []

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
  const eventMap = new Map<string, {
    event: ScheduleBoardEvent
    audienceIds: Set<number>
    teacherIds: Set<number>
  }>()

  for (const row of eventRows as any[]) {
    const scheduleId = positiveInteger(row.schedule_id)
    const seriesId = positiveInteger(row.series_id)
    const audienceId = positiveInteger(row.audience_id)
    const pairNumber = positiveInteger(row.pair_number)
    const dayOfWeek = Number(row.day_of_week)
    if (!scheduleId || !seriesId || !audienceId || !pairNumber || !Number.isFinite(dayOfWeek)) continue

    const lessonType = classTypeLabel(row.classType_id == null ? null : Number(row.classType_id))
    const audienceName = String(row.audience_name ?? '').trim() || `Состав #${audienceId}`
    audienceMap.set(audienceId, {
      id: audienceId,
      name: audienceName,
      studentCount: Math.max(0, Number(row.student_count) || 0)
    })
    const audience = audienceMap.get(audienceId)!
    const teacherId = positiveInteger(row.teacher_id)
    const teacherName = String(row.teacher_name ?? '').trim()
    const roomId = positiveInteger(row.room_id)
    const roomName = String(row.room_name ?? '').trim() || null
    const startTime = String(row.start_time ?? '').trim()
    const endTime = String(row.end_time ?? '').trim()
    const startWeek = positiveInteger(row.start_week)
    const endWeek = positiveInteger(row.end_week)
    const skipWeeks = Math.max(0, Number(row.skip_weeks) || 0)
    const eventKey = [
      seriesId,
      dayOfWeek,
      pairNumber,
      startTime,
      endTime,
      roomId ?? roomName ?? '',
      startWeek ?? '',
      endWeek ?? '',
      skipWeeks
    ].join('\u001f')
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
      if (!existing.audienceIds.has(audienceId)) {
        existing.audienceIds.add(audienceId)
        existing.event.audiences.push(audience)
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
        seriesId,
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
        audienceId,
        audiences: [audience],
        occurrenceCount: positiveInteger(row.occurrence_count) ?? 1,
        firstLessonDate: isoDateValue(row.first_lesson_date),
        lastLessonDate: isoDateValue(row.last_lesson_date),
        isManualOverride: Boolean(row.is_manual_override),
        manualOverrideMask: Math.max(0, Number(row.manual_override_mask) || 0),
        lockMask: Math.max(0, Number(row.lock_mask) || 0)
      },
      audienceIds: new Set([audienceId]),
      teacherIds: new Set(teacherId ? [teacherId] : [])
    })
  }

  const events = Array.from(eventMap.values()).map(({ event }) => {
    event.audiences.sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
    event.teachers.sort((left, right) => left.name.localeCompare(right.name, 'ru'))
    event.audienceId = event.audiences[0]?.id ?? event.audienceId
    event.teacherName = event.teachers.map((teacher) => teacher.name).join(', ') || null
    return event
  })

  const audiences = Array.from(audienceMap.values()).sort((left, right) =>
    left.name.localeCompare(right.name, 'ru', { numeric: true })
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
    timeSlots,
    audiences,
    events,
    unassignedItems: unassigned.items,
    unassignedContextAvailable: unassigned.contextAvailable,
    unassignedError: unassigned.error
  }
}
