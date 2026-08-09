import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getMsuSchedDbPool, sql } from '@/lib/db'
import { buildMaxStudentSchedule, getMoscowDate, getWeekDates, isIsoDate } from './date'
import type { MaxScheduleLesson, MaxStudentSchedule } from './types'

const queryPath = path.join(process.cwd(), 'sql', 'fetch_max_student_schedule.sql')
let productionQuery: Promise<string> | null = null

async function getQuery(): Promise<string> {
  const source = process.env.NODE_ENV === 'development'
    ? await readFile(queryPath, 'utf8')
    : await (productionQuery ??= readFile(queryPath, 'utf8'))
  const marker = '-- APP_QUERY_BEGIN'
  const markerIndex = source.indexOf(marker)
  if (markerIndex < 0) throw new Error(`В ${path.basename(queryPath)} отсутствует маркер ${marker}`)
  return source.slice(markerIndex + marker.length).trim()
}

type ScheduleRow = {
  schedule_id: number
  lesson_date: string
  start_time: string
  end_time: string
  subject_name: string | null
  series_name: string | null
  class_type_name: string | null
  teacher_id: number | null
  teacher_name: string | null
  sex_id: number | null
  sex_name: string | null
  sex_short: string | null
  room_name: string | null
}

function rowsToLessons(rows: ScheduleRow[]): MaxScheduleLesson[] {
  const lessons = new Map<number, MaxScheduleLesson & { teacherMap: Map<number, MaxScheduleLesson['teachers'][number]> }>()

  for (const row of rows) {
    const id = Number(row.schedule_id)
    if (!Number.isSafeInteger(id) || id <= 0) continue
    const existing = lessons.get(id) ?? {
      id,
      date: String(row.lesson_date),
      startTime: String(row.start_time),
      endTime: String(row.end_time),
      subject: String(row.subject_name || row.series_name || 'Занятие').trim(),
      classType: String(row.class_type_name || 'Вид занятия не указан').trim(),
      teachers: [],
      teacherMap: new Map(),
      room: row.room_name == null ? null : String(row.room_name).trim() || null
    }
    const teacher = row.teacher_name == null ? '' : String(row.teacher_name).trim()
    const teacherId = Number(row.teacher_id)
    if (teacher && Number.isSafeInteger(teacherId) && teacherId > 0 && !existing.teacherMap.has(teacherId)) {
      const sexId = row.sex_id == null ? null : Number(row.sex_id)
      existing.teacherMap.set(teacherId, {
        id: teacherId,
        name: teacher,
        sexId: sexId != null && Number.isSafeInteger(sexId) ? sexId : null,
        sexName: row.sex_name == null ? null : String(row.sex_name).trim() || null,
        sexShort: row.sex_short == null ? null : String(row.sex_short).trim() || null
      })
    }
    lessons.set(id, existing)
  }

  return Array.from(lessons.values(), ({ teacherMap, ...lesson }) => ({
    ...lesson,
    teachers: Array.from(teacherMap.values())
  }))
}

export async function loadMaxStudentSchedule(
  studentId: number,
  selectedDate: string,
  now = new Date()
): Promise<MaxStudentSchedule> {
  if (!Number.isSafeInteger(studentId) || studentId <= 0) throw new Error('Некорректная сессия студента.')
  const actualToday = getMoscowDate(now)
  const safeSelectedDate = isIsoDate(selectedDate) ? selectedDate : actualToday
  const weekDates = getWeekDates(safeSelectedDate)
  const rangeEnd = new Date(`${weekDates[6]}T00:00:00Z`)
  rangeEnd.setUTCDate(rangeEnd.getUTCDate() + 1)
  const rangeEndIso = rangeEnd.toISOString().slice(0, 10)

  const pool = await getMsuSchedDbPool()
  const result = await pool.request()
    .input('student_id', sql.Int, studentId)
    .input('range_start', sql.Date, weekDates[0])
    .input('range_end', sql.Date, rangeEndIso)
    .query<ScheduleRow>(await getQuery())

  return buildMaxStudentSchedule(safeSelectedDate, rowsToLessons(result.recordset ?? []), actualToday)
}
