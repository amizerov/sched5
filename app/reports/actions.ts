'use server'

import { readFile } from 'fs/promises'
import path from 'path'
import sql from 'mssql'

import { getDbPool, getMsuSchedDbPool } from '@/lib/db'
import { buildPrintableScheduleEvents, type PrintableReportGroup, type PrintableScheduleEvent, type PrintableScheduleSourceRow } from '@/lib/printable-schedule-report'

const APP_QUERY_MARKER = '-- APP_QUERY_START'
let reportSql: string | null = null
let reportGroupsSql: string | null = null
let reportPlansSql: string | null = null
let reportFormsSql: string | null = null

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

async function getReportPlansSql(): Promise<string> {
  if (!reportPlansSql || process.env.NODE_ENV !== 'production') {
    const source = await readFile(path.join(process.cwd(), 'sql', 'fetch_printable_report_plans.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) throw new Error(`В SQL планов печатной формы отсутствует маркер ${APP_QUERY_MARKER}`)
    const query = source.slice(markerIndex + APP_QUERY_MARKER.length)
    if (process.env.NODE_ENV !== 'production') return query
    reportPlansSql = query
  }
  return reportPlansSql
}

async function getReportFormsSql(): Promise<string> {
  if (!reportFormsSql || process.env.NODE_ENV !== 'production') {
    const source = await readFile(path.join(process.cwd(), 'sql', 'fetch_printable_report_forms.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) throw new Error(`В SQL форм обучения печатной формы отсутствует маркер ${APP_QUERY_MARKER}`)
    const query = source.slice(markerIndex + APP_QUERY_MARKER.length)
    if (process.env.NODE_ENV !== 'production') return query
    reportFormsSql = query
  }
  return reportFormsSql
}

export type PrintableScheduleResult =
  | { success: true; events: PrintableScheduleEvent[] }
  | { success: false; events: []; message: string }

export type PrintableGroupsResult =
  | { success: true; groups: PrintableReportGroup[] }
  | { success: false; groups: []; message: string }

export type PrintableReportPlan = { id: number; name: string }
export type PrintableReportForm = { id: number; name: string }
export type PrintablePlansResult =
  | { success: true; plans: PrintableReportPlan[] }
  | { success: false; plans: []; message: string }

export type PrintableFormsResult =
  | { success: true; forms: PrintableReportForm[] }
  | { success: false; forms: []; message: string }

export async function loadPrintableReportForms(input: {
  facultyNFirm: number
  timetableId: number
  educationLevelId: number
}): Promise<PrintableFormsResult> {
  const values = [input.facultyNFirm, input.timetableId, input.educationLevelId].map(Number)
  if (!values.every((value) => Number.isInteger(value) && value > 0)) {
    return { success: false, forms: [], message: 'Не удалось определить учебный контекст отчёта.' }
  }
  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('faculty_nfirm', sql.Int, values[0])
      .input('timetable_id', sql.Int, values[1])
      .input('education_level_id', sql.Int, values[2])
      .query(await getReportFormsSql())
    return {
      success: true,
      forms: (result.recordset ?? []).map((row: Record<string, unknown>) => ({
        id: Number(row.form_id),
        name: String(row.form_name ?? row.form_id).trim()
      }))
    }
  } catch (error) {
    console.error('[reports/loadPrintableReportForms]', error)
    return { success: false, forms: [], message: error instanceof Error ? error.message : 'Не удалось загрузить формы обучения.' }
  }
}

export async function loadPrintableReportPlans(input: {
  facultyNFirm: number
  timetableId: number
  educationLevelId: number
  educationFormId: number
  courseNo: number
}): Promise<PrintablePlansResult> {
  const values = [input.facultyNFirm, input.timetableId, input.educationLevelId, input.educationFormId, input.courseNo].map(Number)
  if (!values.every((value) => Number.isInteger(value) && value > 0)) {
    return { success: false, plans: [], message: 'Не удалось определить учебный контекст отчёта.' }
  }
  try {
    const pool = await getDbPool()
    const result = await pool.request()
      .input('faculty_nfirm', sql.Int, values[0])
      .input('timetable_id', sql.Int, values[1])
      .input('education_level_id', sql.Int, values[2])
      .input('education_form_id', sql.Int, values[3])
      .input('course_no', sql.Int, values[4])
      .query(await getReportPlansSql())
    return {
      success: true,
      plans: (result.recordset ?? []).map((row: Record<string, unknown>) => ({
        id: Number(row.plan_id),
        name: String(row.plan_name ?? row.plan_id).trim()
      }))
    }
  } catch (error) {
    console.error('[reports/loadPrintableReportPlans]', error)
    return { success: false, plans: [], message: error instanceof Error ? error.message : 'Не удалось загрузить учебные планы.' }
  }
}

export async function loadPrintableReportGroups(input: {
  facultyNFirm: number
  timetableId: number
  educationLevelId: number
  educationFormId: number
  courseNo: number
  educPlanId: number
}): Promise<PrintableGroupsResult> {
  const values = [input.facultyNFirm, input.timetableId, input.educationLevelId, input.educationFormId, input.courseNo, input.educPlanId].map(Number)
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
      .input('education_form_id', sql.Int, values[3])
      .input('course_no', sql.Int, values[4])
      .input('educ_plan_id', sql.Int, values[5])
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
  educationFormId: number
  courseNo: number
  educPlanId: number
}): Promise<PrintableScheduleResult> {
  const facultyNFirm = Number(input.facultyNFirm)
  const timetableId = Number(input.timetableId)
  const educationLevelId = Number(input.educationLevelId)
  const educationFormId = Number(input.educationFormId)
  const courseNo = Number(input.courseNo)
  const educPlanId = Number(input.educPlanId)
  if (![facultyNFirm, timetableId, educationLevelId, educationFormId, courseNo, educPlanId].every((value) => Number.isInteger(value) && value > 0)) {
    return { success: false, events: [], message: 'Заполните все параметры печатной формы.' }
  }

  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool.request()
      .input('faculty_nfirm', sql.Int, facultyNFirm)
      .input('timetable_id', sql.Int, timetableId)
      .input('education_level_id', sql.Int, educationLevelId)
      .input('education_form_id', sql.Int, educationFormId)
      .input('course_no', sql.Int, courseNo)
      .input('educ_plan_id', sql.Int, educPlanId)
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
