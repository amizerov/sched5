'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import sql from 'mssql'

import { getDbPool, getMsuSchedDbPool } from '@/lib/db'
import { buildPrintableScheduleEvents, type PrintableReportGroup, type PrintableScheduleEvent, type PrintableScheduleSourceRow } from '@/lib/printable-schedule-report'

const APP_QUERY_MARKER = '-- APP_QUERY_START'
let reportSql: string | null = null
let reportGroupsSql: string | null = null

async function getReportSql(): Promise<string> {
  if (!reportSql || process.env.NODE_ENV !== 'production') {
    const source = await readFile(path.join(process.cwd(), 'sql', 'fetch_printable_course_schedule.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) throw new Error(`В SQL печатной формы отсутствует маркер ${APP_QUERY_MARKER}`)
    const query = source.slice(markerIndex + APP_QUERY_MARKER.length)
    if (process.env.NODE_ENV !== 'production') return query
    reportSql = query
  }
  return reportSql
}

async function getReportGroupsSql(): Promise<string> {
  if (!reportGroupsSql || process.env.NODE_ENV !== 'production') {
    const source = await readFile(path.join(process.cwd(), 'sql', 'fetch_printable_report_groups.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) throw new Error(`В SQL групп печатной формы отсутствует маркер ${APP_QUERY_MARKER}`)
    const query = source.slice(markerIndex + APP_QUERY_MARKER.length)
    if (process.env.NODE_ENV !== 'production') return query
    reportGroupsSql = query
  }
  return reportGroupsSql
}

export type PrintableScheduleResult =
  | { success: true; events: PrintableScheduleEvent[] }
  | { success: false; events: []; message: string }

export type PrintableGroupsResult =
  | { success: true; groups: PrintableReportGroup[] }
  | { success: false; groups: []; message: string }

export async function loadPrintableReportGroups(input: {
  facultyNFirm: number
  timetableId: number
  educationLevelId: number
  courseNo: number
}): Promise<PrintableGroupsResult> {
  const values = [input.facultyNFirm, input.timetableId, input.educationLevelId, input.courseNo].map(Number)
  if (!values.every((value) => Number.isInteger(value) && value > 0)) {
    return { success: false, groups: [], message: 'Не удалось определить учебный контекст отчёта.' }
  }
  try {
    // AudienceGroup stores canonical NewStud Group_Stud identifiers. Run this
    // cross-database query from NewStud so columns are academic groups.
    const pool = await getDbPool()
    const result = await pool.request()
      .input('faculty_nfirm', sql.Int, values[0])
      .input('timetable_id', sql.Int, values[1])
      .input('education_level_id', sql.Int, values[2])
      .input('course_no', sql.Int, values[3])
      .query(await getReportGroupsSql())
    return {
      success: true,
      groups: (result.recordset ?? []).map((row: Record<string, unknown>) => ({
        id: Number(row.group_id),
        name: String(row.group_name ?? row.group_id).trim(),
        studentCount: row.student_count == null ? null : Number(row.student_count)
      }))
    }
  } catch (error) {
    console.error('[reports/loadPrintableReportGroups]', error)
    return { success: false, groups: [], message: error instanceof Error ? error.message : 'Не удалось загрузить группы.' }
  }
}

export async function loadPrintableCourseSchedule(input: {
  facultyNFirm: number
  timetableId: number
  educationLevelId: number
  courseNo: number
}): Promise<PrintableScheduleResult> {
  const facultyNFirm = Number(input.facultyNFirm)
  const timetableId = Number(input.timetableId)
  const educationLevelId = Number(input.educationLevelId)
  const courseNo = Number(input.courseNo)
  if (![facultyNFirm, timetableId, educationLevelId, courseNo].every((value) => Number.isInteger(value) && value > 0)) {
    return { success: false, events: [], message: 'Заполните все параметры печатной формы.' }
  }

  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('faculty_nfirm', sql.Int, facultyNFirm)
      .input('timetable_id', sql.Int, timetableId)
      .input('education_level_id', sql.Int, educationLevelId)
      .input('course_no', sql.Int, courseNo)
      .query(await getReportSql())

    const rows: PrintableScheduleSourceRow[] = (result.recordset ?? []).map((row: Record<string, unknown>) => ({
      scheduleId: Number(row.schedule_id),
      seriesId: Number(row.series_id),
      seriesName: String(row.series_name ?? '').trim(),
      classTypeName: String(row.class_type_name ?? '').trim(),
      dayOfWeek: Number(row.day_of_week),
      startTime: String(row.start_time ?? '').trim(),
      endTime: String(row.end_time ?? '').trim(),
      lessonDate: String(row.lesson_date ?? '').slice(0, 10),
      roomName: String(row.room_name ?? '').trim(),
      audienceNames: String(row.audience_names ?? '').trim(),
      teacherNames: String(row.teacher_names ?? '').trim(),
      groupIds: String(row.group_ids ?? '').split(',').map(Number).filter((id) => Number.isInteger(id) && id > 0)
    }))
    return { success: true, events: buildPrintableScheduleEvents(rows) }
  } catch (error) {
    console.error('[reports/loadPrintableCourseSchedule]', error)
    return {
      success: false,
      events: [],
      message: error instanceof Error ? error.message : 'Не удалось сформировать печатную форму.'
    }
  }
}
