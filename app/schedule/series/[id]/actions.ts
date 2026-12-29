'use server'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDbPool, getSchedTmpDbPool } from '@/lib/db'
import { getSeriesAudienceSelections, syncSeriesAudiences } from '@/lib/audiences'
import { resolveRoomLabelById } from '@/lib/rooms'
import { getSeriesMetadataColumns } from '@/lib/seriesMetadata'
import type { AudienceSummary } from '@/lib/audienceTypes'
import type { CommonSeriesPlanLoadInput } from '@/lib/plan-flow-types'
import type { SeriesNavigationLoad } from '@/lib/series-plan-navigation'
import { deleteSeriesPlanLoadLinks, lockSeriesPlanLoadAssignments, upsertSeriesPlanLoadLink } from '@/lib/seriesPlanLoads'
import { selectPlanLoadsRequiringValidation, validatePlanLoadAudienceAssignments, validatePlanLoadsForScheduling } from '@/lib/plan-load-validation'
import { resolvePlanLoadAudienceAssignments } from '@/lib/plan-load-audience-resolution'
import { checkPlacement } from '@/lib/schedule-placement-db'
import { ensureScheduleRoomRefs } from '@/lib/schedule-room-refs'
import { buildPlacementCheck, collectRoomCapacityWarnings, type PlacementCheck } from '@/lib/schedule-placement'
import type { LessonRecord } from '../components/LessonsTable'
import { assertBellSchemasBelongToTimetable } from '@/lib/bell-schemes'
import { ensureTeacherRefs, enrichTemplateSlotsWithResolvedRooms, getTermDates, syncSeriesTemplate, type SeriesTemplateSlot, type SeriesWeekParity } from '../new/actions'
import { assertActiveLessonsInsidePeriod, calculatePeriodWeeks, findTemplateSlotOutsidePeriod } from '@/lib/series-period'
import { normalizeSeriesPlacementMode } from '@/lib/series-placement-mode'
import sql from 'mssql'
import { authorize } from '@/lib/auth/authorization'
import {
  parseRowVersionFailure,
  requireExpectedRowVersion,
  ROW_VERSION_CONFLICT,
  rowVersionToHex,
  throwRowVersionConflict
} from '@/lib/row-version'
import { appendScheduleAuditEvent, getSeriesAuditSnapshot } from '@/lib/schedule-audit'
import { resolveSeriesEducationLevel } from '@/lib/education-level-server'
import { getSubPlanSummaryById } from '../actions'

type Semestr = 1 | 2

export interface SeriesEditorData {
  templateApplyMode?: 'template-safe' | 'template-overwrite' | 'manual-list'
  placementValidationLessonIds?: string[]
  expectedLessonVersions?: Array<{ id: string; rowVersion: string }>
  series: {
    id: string
    rowVersion?: string | null
    name: string
    subject: string
    course: string
    year: string
    semester: string
    lessonType: string
    hours: string

    // Optional metadata for SeriesContext
    timetableId?: number | null
    timetableName?: string | null
    educPlanId?: number | null
    educPlanName?: string | null
    subPlanId?: number | null
    contextSubPlanId?: number | null
    subPlanName?: string | null
    subPlanNumber?: string | null
    studentCount?: number | null
    typeBusinessId?: number | null
    educationLevelId?: number | null
    educationLevelName?: string | null
    formEducId?: number | null
    formEducName?: string | null
    facultetId?: number | null
    kursNumber?: number | null
    academicYearStart?: number | null
    semestr?: Semestr | null
    subjectId?: number | null
    classTypeId?: number | null
    componentWeeksCount?: number | null
    componentTotalHours?: number | null
    componentHoursPerWeek?: number | null
    prepods?: string[]
    prepodIds?: Array<number | null>
    audiences?: AudienceSummary[]
    groups?: string[]
    groupIds?: Array<number | null>
    groupStudentCounts?: Array<number | null>
    weeksCount?: number | null
    startDate?: string | null
    endDate?: string | null
    bellScheduleId?: number | null
    defaultRoomId?: number | null
    defaultRoomName?: string | null
    startWeek?: number | null
    skipWeeks?: number | null
    weekParity?: SeriesWeekParity | null
    planLoads?: CommonSeriesPlanLoadInput[]
    navigationLoads?: SeriesNavigationLoad[]
    timetableAcademicYearStart?: number | null
  }
  lessons: LessonRecord[]
  templateSlots?: SeriesTemplateSlot[]
  loadError?: string | null
}

const MSU_SCHED = 'msu_sched.dbo'
let academicContextSql: string | null = null

function escapeXmlAttribute(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export interface LessonPlacementInput {
  scheduleId?: string | number | null
  date: string
  startTime: string
  endTime: string
  roomId?: number | null
  roomName?: string | null
  prepods: string[]
  audienceIds: number[]
  facultyId?: number | null
  listenerCount?: number | null
  roomCapacity?: number | null
}

function parseId(value: string): number {
  const n = Number.parseInt(value, 10)
  return Number.isFinite(n) ? n : NaN
}

function toDateTime(date: string, time: string): Date {
  // ожидаем date: YYYY-MM-DD, time: HH:mm
  return new Date(`${date}T${time}:00`)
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

function toIsoDate(dateValue: any): string {
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue)
  if (Number.isNaN(d.getTime())) return ''
  const year = d.getFullYear()
  const month = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function toHHmm(dateValue: any): string {
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue)
  if (Number.isNaN(d.getTime())) return ''
  return d.toTimeString().slice(0, 5)
}

function classTypeLabel(classTypeId: number | null): string {
  switch (classTypeId) {
    case 1:
      return 'Лекция'
    case 2:
      return 'Семинар'
    case 3:
      return 'Лабораторная работа'
    case 4:
      return 'Практикум'
    case 5:
      return 'Зачет'
    case 6:
      return 'Экзамен'
    default:
      return ''
  }
}

function parseAcademicYearStart(value: string | null | undefined): number | null {
  const raw = String(value ?? '').trim()
  if (!raw) return null
  const m = raw.match(/^(\d{4})\s*-/)
  if (m) {
    const y = Number(m[1])
    return Number.isFinite(y) ? y : null
  }
  const y = Number.parseInt(raw, 10)
  return Number.isFinite(y) ? y : null
}

function semestrLabelFromPeriodName(periodName: string | null | undefined): string {
  const raw = String(periodName ?? '').toLowerCase()
  if (raw.includes('1') || raw.includes('перв') || raw.includes('осен')) return 'Осенний'
  if (raw.includes('2') || raw.includes('втор') || raw.includes('весен')) return 'Весенний'
  return ''
}

function parseSemestrFromPeriodName(periodName: string | null | undefined): Semestr | null {
  const raw = String(periodName ?? '').toLowerCase()
  if (raw.includes('1') || raw.includes('перв') || raw.includes('осен')) return 1
  if (raw.includes('2') || raw.includes('втор') || raw.includes('весен')) return 2
  return null
}

function courseLabelFromNumber(kursNumber: number | null): string {
  const k = kursNumber == null ? NaN : Number(kursNumber)
  if (!Number.isFinite(k) || k <= 0) return ''
  const map: Record<number, string> = { 1: '1-ый', 2: '2-ой', 3: '3-ий', 4: '4-ый', 5: '5-ый', 6: '6-ой' }
  return map[k] ?? `${k}-ый`
}

function parseWeekParity(value: unknown): SeriesWeekParity | null {
  if (value == null || value === '') return null
  const numeric = Number(value)
  if (numeric === 1) return 'odd'
  if (numeric === 2) return 'even'
  return 'all'
}

function parseStartWeek(value: unknown): number | null {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 1) return null
  return Math.trunc(numeric)
}

function parseSkipWeeks(value: unknown): number | null {
  const numeric = Number(value)
  if (!Number.isFinite(numeric) || numeric < 0) return null
  return Math.max(0, Math.min(4, Math.trunc(numeric)))
}

function deriveWeekPatternFromLegacyWeekParity(weekParity: SeriesWeekParity | null): { startWeek: number; skipWeeks: number } | null {
  if (weekParity === 'odd') return { startWeek: 1, skipWeeks: 1 }
  if (weekParity === 'even') return { startWeek: 2, skipWeeks: 1 }
  if (weekParity === 'all') return { startWeek: 1, skipWeeks: 0 }
  return null
}

function getClassTypeId(lessonType: string): number | null {
  const raw = String(lessonType ?? '').trim()
  const n = Number.parseInt(raw, 10)
  if (Number.isFinite(n) && n > 0) return n
  switch (raw) {
    case 'Лекция':
      return 1
    case 'Семинар':
      return 2
    case 'Лабораторная работа':
      return 3
    case 'Практикум':
      return 4
    case 'Зачет':
      return 5
    case 'Экзамен':
      return 6
    default:
      return null
  }
}

function buildSeriesName(subject: string, lessonType: string, fallbackName: string): string {
  const cleanSubject = String(subject ?? '').trim()
  const cleanLessonType = String(lessonType ?? '').trim()
  const cleanFallback = String(fallbackName ?? '').trim()

  if (cleanSubject && cleanLessonType) return `${cleanSubject} - ${cleanLessonType}`
  if (cleanSubject) return cleanSubject
  return cleanFallback
}

function extractSubjectFromSeriesName(seriesName: string, lessonType: string): string {
  const cleanSeriesName = String(seriesName ?? '').trim()
  const cleanLessonType = String(lessonType ?? '').trim()

  if (!cleanSeriesName) return ''
  if (!cleanLessonType) return cleanSeriesName

  const suffix = ` - ${cleanLessonType}`
  if (cleanSeriesName.endsWith(suffix)) {
    return cleanSeriesName.slice(0, -suffix.length).trim()
  }

  return cleanSeriesName
}

async function getSeriesComponentLoad(args: {
  pool: Awaited<ReturnType<typeof getDbPool>>
  facultyId: number | null
  educPlanId: number | null
  subPlanId: number | null
  subjectId: number | null
  classTypeId: number | null
  academicYearStart: number | null
  kursNumber: number | null
  semestr: Semestr | null
}): Promise<{ weeksCount: number | null; totalHours: number | null; hoursPerWeek: number | null } | null> {
  const { pool, facultyId, educPlanId, subPlanId, subjectId, classTypeId, academicYearStart, kursNumber, semestr } = args
  if (!facultyId || !educPlanId || !subPlanId || !subjectId || !classTypeId || !academicYearStart || !kursNumber || !semestr) return null

  const loadColumn = (() => {
    switch (classTypeId) {
      case 1:
        return 'ct.Lect_Load'
      case 2:
        return 'ct.Sem_Load'
      case 3:
        return 'ct.Lab_Load'
      case 4:
        return 'ct.Pract_Load'
      default:
        return null
    }
  })()

  if (!loadColumn) return null

  const numTerm = (kursNumber - 1) * 2 + semestr
  const yearEnter = academicYearStart - kursNumber + 1

  const result = await pool.request()
    .input('NFirm', sql.Int, facultyId)
    .input('PlanID', sql.Int, educPlanId)
    .input('SubPlanID', sql.Int, subPlanId)
    .input('SubjectID', sql.Int, subjectId)
    .input('NumTerm', sql.Int, numTerm)
    .input('YearEnter', sql.Int, yearEnter)
    .query(`
      SELECT TOP 1
        Weeks_Count = ct.Quan_Week,
        Hours_Per_Week = ${loadColumn},
        Total_Hours = CASE WHEN ct.Quan_Week IS NULL THEN NULL ELSE ct.Quan_Week * ${loadColumn} END
      FROM dbo.Comp_Term ct
      INNER JOIN dbo.Subject_Name_Order sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = @PlanID
      WHERE ct.NFirm = @NFirm
        AND ct.FK_Sub_Plan = @SubPlanID
        AND ct.Num_Term = @NumTerm
        AND sno.FK_Subject_Name = @SubjectID
        AND ISNULL(${loadColumn}, 0) > 0
        AND ct.Beg_Act <= @YearEnter
        AND (ct.End_Act = 0 OR ct.End_Act >= @YearEnter)
      ORDER BY ct.PrK_Comp_Term
    `)

  const row = result.recordset?.[0]
  if (!row) return null

  return {
    weeksCount: row.Weeks_Count == null ? null : Number(row.Weeks_Count),
    totalHours: row.Total_Hours == null ? null : Number(row.Total_Hours),
    hoursPerWeek: row.Hours_Per_Week == null ? null : Number(row.Hours_Per_Week)
  }
}

function normalizeTeacherIds(values: Array<number | string> | null | undefined): number[] {
  return Array.from(
    new Set(
      (values ?? [])
        .map((value) => (typeof value === 'number' ? Math.trunc(value) : Number.parseInt(String(value), 10)))
        .filter((value) => Number.isFinite(value) && value > 0)
    )
  )
}

function normalizeTeacherName(value: unknown): string {
  const normalized = String(value ?? '').trim().replace(/\s+/g, ' ')
  return normalized.length > 150 ? normalized.slice(0, 150) : normalized
}

function buildTeacherIdMap(names: string[] | null | undefined, ids: Array<number | string> | null | undefined): Map<string, number> {
  const map = new Map<string, number>()
  const normalizedIds = normalizeTeacherIds(ids)

  ;(names ?? []).forEach((name, index) => {
    const key = String(name ?? '').trim()
    const id = normalizedIds[index]
    if (!key || !id) return
    map.set(key, id)
  })

  return map
}

export async function loadSeriesForEdit(seriesId: string): Promise<SeriesEditorData> {
  const startedAt = performance.now()

  try {
    const idNum = parseId(seriesId)
    if (!Number.isFinite(idNum)) {
      throw new Error('Invalid series id')
    }
    const pool = await getDbPool()
    const metadataColumns = await getSeriesMetadataColumns()

    const seriesRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        SELECT TOP 1
          s.id            AS series_id,
          s.row_version   AS series_row_version,
          s.Name          AS series_name,
          s.Description   AS series_description,
          s.hoursLoad     AS hoursLoad,
          s.classType_id  AS classType_id,
          s.subject_id    AS subject_id,
          s.timetable_id  AS timetable_id,
          s.educplan_id   AS educplan_id,
          ${metadataColumns.subPlanId ? 's.subplan_id     AS subplan_id,' : 'CAST(NULL AS INT) AS subplan_id,'}
          ${metadataColumns.kurs ? 's.kurs          AS kurs_number,' : 'CAST(NULL AS INT) AS kurs_number,'}
          ${metadataColumns.typeBusinessId ? 's.type_business_id AS type_business_id,' : 'CAST(NULL AS INT) AS type_business_id,'}
          ${metadataColumns.formEducId ? 's.form_educ_id AS form_educ_id,' : 'CAST(NULL AS INT) AS form_educ_id,'}
          ${metadataColumns.educYearStart ? 's.educ_year_start  AS educ_year_start,' : 'CAST(NULL AS INT) AS educ_year_start,'}
          ${metadataColumns.roomId ? 's.room_id       AS default_room_id,' : 'CAST(NULL AS INT) AS default_room_id,'}
          ${metadataColumns.roomName ? 's.room_name     AS default_room_name,' : 'CAST(NULL AS NVARCHAR(200)) AS default_room_name,'}
          t.facultet_id  AS facultet_id,
          t.[Name]        AS timetable_name,
          t.academic_year AS academic_year,
          t.period_name   AS period_name
        FROM ${MSU_SCHED}.Series s
        LEFT JOIN ${MSU_SCHED}.Timetable t ON t.id = s.timetable_id
        WHERE s.id = @series_id
        `
      )

    const templateMetaRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        IF COL_LENGTH(N'${MSU_SCHED}.Series', N'weeks_count') IS NOT NULL
        BEGIN
          DECLARE @sql NVARCHAR(MAX) = N'
            SELECT TOP 1
              weeks_count,
              start_date,
              end_date,
              bellSchema_id,
              ' + CASE
                    WHEN COL_LENGTH(N'${MSU_SCHED}.Series', N'start_week') IS NOT NULL THEN N'start_week'
                    ELSE N'CAST(NULL AS INT) AS start_week'
                  END + N',
              ' + CASE
                    WHEN COL_LENGTH(N'${MSU_SCHED}.Series', N'skip_weeks') IS NOT NULL THEN N'skip_weeks'
                    ELSE N'CAST(NULL AS TINYINT) AS skip_weeks'
                  END + N',
              ' + CASE
                    WHEN COL_LENGTH(N'${MSU_SCHED}.Series', N'week_parity') IS NOT NULL THEN N'week_parity'
                    ELSE N'CAST(NULL AS TINYINT) AS week_parity'
                  END + N'
            FROM ${MSU_SCHED}.Series
            WHERE id = @series_id'

          EXEC sp_executesql @sql, N'@series_id INT', @series_id = @series_id
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS INT) AS weeks_count,
            CAST(NULL AS DATE) AS start_date,
            CAST(NULL AS DATE) AS end_date,
            CAST(NULL AS INT) AS bellSchema_id,
            CAST(NULL AS INT) AS start_week,
            CAST(NULL AS TINYINT) AS skip_weeks,
            CAST(NULL AS TINYINT) AS week_parity
        END
        `
      )

    if (!seriesRes.recordset?.length) {
      return {
        series: {
          id: seriesId,
          name: '',
          subject: '',
          course: '',
          year: '',
          semester: '',
          lessonType: '',
          hours: ''
        },
        lessons: []
      }
    }

    const row: any = seriesRes.recordset[0]
    const metaRow: any = templateMetaRes.recordset?.[0] ?? {}
    const parsedWeekParity = parseWeekParity(metaRow?.week_parity)
    const legacyWeekPattern = deriveWeekPatternFromLegacyWeekParity(parsedWeekParity)
    const parsedStartWeek = parseStartWeek(metaRow?.start_week)
    const parsedSkipWeeks = parseSkipWeeks(metaRow?.skip_weeks)
    const hasExplicitWeekPattern = parsedStartWeek != null || parsedSkipWeeks != null

    const classTypeId = row.classType_id == null ? null : Number(row.classType_id)
    const subjectId = row.subject_id == null ? null : Number(row.subject_id)
    const timetableId = row.timetable_id == null ? null : Number(row.timetable_id)
    const educPlanId = row.educplan_id == null ? null : Number(row.educplan_id)
    const subPlanId = row.subplan_id == null ? null : Number(row.subplan_id)
    const storedCourse = Number(row.kurs_number) > 0 ? Number(row.kurs_number) : null
    const typeBusinessId = row.type_business_id == null ? null : Number(row.type_business_id)
    const storedFormId = Number(row.form_educ_id) > 0 ? Number(row.form_educ_id) : null
    const academicYearStartFromSeries = row.educ_year_start == null ? null : Number(row.educ_year_start)

    const academicYearRaw = row.academic_year == null ? '' : String(row.academic_year).trim()
    const yearStartFromTimetable = parseAcademicYearStart(academicYearRaw)
    const academicYearStart = academicYearStartFromSeries ?? yearStartFromTimetable
    const yearStr = academicYearRaw || (academicYearStart ? `${academicYearStart}-${academicYearStart + 1}` : '')

    const semesterLabel = semestrLabelFromPeriodName(row.period_name)
    const semestr = parseSemestrFromPeriodName(row.period_name)
    const [educationLevelResolution, academicContext] = await Promise.all([
      resolveSeriesEducationLevel(idNum),
      (async () => {
        try {
          academicContextSql ??= await readFile(path.join(process.cwd(), 'sql', 'fetch_series_editor_academic_context.sql'), 'utf8')
          const result = await pool.request()
            .input('series_id', sql.Int, idNum)
            .input('stored_subplan_id', sql.Int, subPlanId)
            .input('stored_course', sql.Int, storedCourse)
            .input('stored_form_id', sql.Int, storedFormId)
            .query<{
              faculty_nfirm: number | null
              plan_name: string | null
              subplan_id: number | null
              subplan_name: string | null
              course_number: number | null
              form_id: number | null
              form_name: string | null
            }>(academicContextSql)
          return result.recordset[0] ?? null
        } catch (error) {
          console.error('Failed to load series academic context', error)
          return null
        }
      })()
    ])
    const kursNumber = academicContext?.course_number ?? storedCourse
    const contextSubPlanId = academicContext ? academicContext.subplan_id : subPlanId
    const subPlanSummary = await getSubPlanSummaryById({
      facultyId: academicContext?.faculty_nfirm,
      planId: educPlanId,
      subPlanId: contextSubPlanId,
      academicYearStart,
      kurs: kursNumber
    })
  const lessonTypeLabel = classTypeLabel(classTypeId) || ''
    const seriesName = String(row.series_name ?? '').trim()
  const subjectName = extractSubjectFromSeriesName(seriesName, lessonTypeLabel)

    const lessonsRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        SELECT sc.id,
               sc.row_version,
               sc.startDt,
               sc.endDt,
               sc.paraNum,
               sc.room_id,
               sc.room_name,
               sc.prepod_id,
               sc.classType_id,
               sc.is_manual_override,
               sc.manual_override_mask,
               sc.manual_override_at,
               sc.series_slot_id,
               sc.occurrence_no,
               sc.is_cancelled,
               templateSlot.day_of_week AS planned_day_of_week,
               templateSlot.slot_index AS planned_slot_index,
               templateSlot.academic_hours,
               sc.[comment],
               sc.lock_mask,
               (
                 SELECT
                   link.audience_id AS id,
                   COALESCE(
                     NULLIF(LTRIM(RTRIM(a.[Name])), N''),
                     NULLIF(LTRIM(RTRIM(a.[ShortName])), N''),
                     CONCAT(N'Состав #', a.id)
                   ) AS [name]
                 FROM ${MSU_SCHED}.x_Schedule_Audience AS link
                 JOIN ${MSU_SCHED}.Audience AS a ON a.id = link.audience_id
                 WHERE link.schedule_id = sc.id
                 ORDER BY a.[Name], a.id
                 FOR JSON PATH
               ) AS audiences_json
        FROM ${MSU_SCHED}.Schedule AS sc
        LEFT JOIN ${MSU_SCHED}.SeriesSlot AS templateSlot
          ON templateSlot.id = sc.series_slot_id
        WHERE sc.series_id = @series_id
        ORDER BY sc.startDt
        `
      )

    const placementCapabilityRes = await pool.request().query(`
      SELECT CASE
        WHEN COL_LENGTH(N'${MSU_SCHED}.SeriesSlot', N'placement_mode') IS NULL THEN 0
        ELSE 1
      END AS has_placement_mode,
      CASE
        WHEN COL_LENGTH(N'${MSU_SCHED}.SeriesSlot', N'time_override') IS NULL THEN 0
        ELSE 1
      END AS has_time_override
    `)
    const placementModeSelect = Number(placementCapabilityRes.recordset?.[0]?.has_placement_mode) === 1
      ? 'ss.placement_mode'
      : 'CAST(NULL AS VARCHAR(10))'
    const hasTimeOverrideColumn = Number(placementCapabilityRes.recordset?.[0]?.has_time_override) === 1
    const timeOverrideSelect = hasTimeOverrideColumn
      ? 'ss.time_override'
      : 'CAST(NULL AS BIT)'

    const templateSlotsRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
        IF OBJECT_ID(N'${MSU_SCHED}.SeriesSlot', N'U') IS NOT NULL
        BEGIN
          SELECT
            ss.id AS series_slot_id,
            ${placementModeSelect} AS placement_mode,
            ${timeOverrideSelect} AS time_override,
            ss.day_of_week,
            ss.slot_index,
            ss.paraNum_id,
            pn.Number AS para_number,
            ss.start_time,
            ss.end_time,
            ss.academic_hours,
            ss.room_id,
            ss.room_name,
            ss.bellSchema_id,
            ss.start_week,
            ss.end_week,
            ss.skip_weeks,
            ss.[comment] AS slot_comment
          FROM ${MSU_SCHED}.SeriesSlot ss
          LEFT JOIN ${MSU_SCHED}.ParaNum pn ON pn.id = ss.paraNum_id
          WHERE series_id = @series_id
            AND is_active = 1
          ORDER BY ss.day_of_week, ss.slot_index
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS TINYINT) AS day_of_week,
            CAST(NULL AS INT) AS series_slot_id,
            CAST(NULL AS VARCHAR(10)) AS placement_mode,
            CAST(NULL AS BIT) AS time_override,
            CAST(NULL AS TINYINT) AS slot_index,
            CAST(NULL AS INT) AS paraNum_id,
            CAST(NULL AS INT) AS para_number,
            CAST(NULL AS TIME(0)) AS start_time,
            CAST(NULL AS TIME(0)) AS end_time,
            CAST(NULL AS DECIMAL(8,2)) AS academic_hours,
            CAST(NULL AS INT) AS room_id,
            CAST(NULL AS NVARCHAR(200)) AS room_name,
            CAST(NULL AS INT) AS bellSchema_id,
            CAST(NULL AS INT) AS start_week,
            CAST(NULL AS INT) AS end_week,
            CAST(NULL AS TINYINT) AS skip_weeks,
            CAST(NULL AS NVARCHAR(500)) AS slot_comment
          WHERE 1 = 0
        END
        `
      )

    const lessonTeacherRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
          IF OBJECT_ID(N'${MSU_SCHED}.x_Schedule_Prepod', N'U') IS NOT NULL
           AND OBJECT_ID(N'${MSU_SCHED}.Prepod', N'U') IS NOT NULL
        BEGIN
          SELECT
            sp.schedule_id AS schedule_id,
            p.id           AS prepod_id,
            p.Name         AS prepod_name
          FROM ${MSU_SCHED}.x_Schedule_Prepod sp
          JOIN ${MSU_SCHED}.Schedule sc ON sc.id = sp.schedule_id
          JOIN ${MSU_SCHED}.Prepod p ON p.id = sp.prepod_id
          WHERE sc.series_id = @series_id
          ORDER BY sp.schedule_id, CASE WHEN sp.prepod_id = sc.prepod_id THEN 0 ELSE 1 END, p.Name
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS INT) AS schedule_id,
            CAST(NULL AS INT) AS prepod_id,
            CAST(NULL AS NVARCHAR(200)) AS prepod_name
          WHERE 1 = 0
        END
        `
      )

    const seriesTeacherRes = await pool
      .request()
      .input('series_id', sql.Int, idNum)
      .query(
        `
          IF OBJECT_ID(N'${MSU_SCHED}.x_Prepod_Series', N'U') IS NOT NULL
           AND OBJECT_ID(N'${MSU_SCHED}.Prepod', N'U') IS NOT NULL
        BEGIN
          SELECT
            ps.prepod_id AS prepod_id,
            p.Name       AS prepod_name
          FROM ${MSU_SCHED}.x_Prepod_Series ps
          JOIN ${MSU_SCHED}.Series s ON s.id = ps.series_id
          JOIN ${MSU_SCHED}.Prepod p ON p.id = ps.prepod_id
          WHERE ps.series_id = @series_id
          ORDER BY CASE WHEN ps.prepod_id = s.prepod_id THEN 0 ELSE 1 END, p.Name
        END
        ELSE
        BEGIN
          SELECT
            CAST(NULL AS INT) AS prepod_id,
            CAST(NULL AS NVARCHAR(200)) AS prepod_name
          WHERE 1 = 0
        END
        `
      )

    const prepodsBySchedule = new Map<string, string[]>()
    for (const row of lessonTeacherRes.recordset || []) {
      const scheduleId = row?.schedule_id == null ? '' : String(row.schedule_id)
      const prepodName = typeof row?.prepod_name === 'string' ? row.prepod_name.trim() : ''
      if (!scheduleId || !prepodName) continue
      const current = prepodsBySchedule.get(scheduleId) ?? []
      current.push(prepodName)
      prepodsBySchedule.set(scheduleId, current)
    }

    const seriesPrepods: Array<{ id: number; name: string }> = (seriesTeacherRes.recordset || [])
      .map((teacher: any) => ({
        id: teacher?.prepod_id == null ? null : Number(teacher.prepod_id),
        name: typeof teacher?.prepod_name === 'string' ? teacher.prepod_name.trim() : ''
      }))
      .filter((teacher: { id: number | null; name: string }): teacher is { id: number; name: string } => Boolean(teacher.id && teacher.name))

    const templateSlots: SeriesTemplateSlot[] = (templateSlotsRes.recordset || [])
      .map((slotRow: any) => ({
        id: slotRow?.series_slot_id == null ? null : Number(slotRow.series_slot_id),
        placementMode: normalizeSeriesPlacementMode(slotRow?.placement_mode),
        timeOverride: slotRow?.time_override == null ? null : Boolean(slotRow.time_override),
        timeOverridePersisted: hasTimeOverrideColumn,
        day: slotRow?.day_of_week == null ? NaN : Number(slotRow.day_of_week),
        slot: slotRow?.slot_index == null ? NaN : Number(slotRow.slot_index),
        storageSlotIndex: slotRow?.slot_index == null ? null : Number(slotRow.slot_index),
        canonicalPairIndex: normalizeSeriesPlacementMode(slotRow?.placement_mode) === 'free'
          ? null
          : slotRow?.para_number == null
            ? null
            : Number(slotRow.para_number) - 1,
        paraNumId: slotRow?.paraNum_id == null ? null : Number(slotRow.paraNum_id),
        paraNum: slotRow?.para_number == null ? null : Number(slotRow.para_number),
        bellSchemaId: slotRow?.bellSchema_id == null ? null : Number(slotRow.bellSchema_id),
        startTime: toHHmm(slotRow?.start_time),
        endTime: toHHmm(slotRow?.end_time),
        academicHours: slotRow?.academic_hours == null ? null : Number(slotRow.academic_hours),
        auditoriya: typeof slotRow?.room_name === 'string' && slotRow.room_name.trim()
          ? slotRow.room_name.trim()
          : slotRow?.room_id == null
            ? ''
            : `Ауд. #${slotRow.room_id}`,
        roomId: slotRow?.room_id == null ? null : Number(slotRow.room_id),
        startWeek: slotRow?.start_week == null ? null : Number(slotRow.start_week),
        endWeek: slotRow?.end_week == null ? null : Number(slotRow.end_week),
        skipWeeks: slotRow?.skip_weeks == null ? null : Number(slotRow.skip_weeks),
        comment: typeof slotRow?.slot_comment === 'string' ? slotRow.slot_comment : null
      }))
      .filter((slot) => Number.isInteger(slot.day) && slot.day >= 0 && slot.day <= 5 && Number.isInteger(slot.slot) && slot.slot >= 0 && slot.slot <= 5 && slot.startTime && slot.endTime)

    const seriesGroups: string[] = []
    const seriesGroupIds: number[] = []
    
    // Создаем мап от названия группы к количеству студентов
    
    const facultyId = row?.facultet_id == null ? null : Number(row.facultet_id)
    const normalizedPlanId = Number.isFinite(educPlanId as number) ? (educPlanId as number) : null
    const normalizedCourseNumber = Number.isFinite(kursNumber as number) ? (kursNumber as number) : null
    const normalizedSemestr = semestr ?? null
    const componentLoad = await getSeriesComponentLoad({
      pool,
      facultyId,
      educPlanId: normalizedPlanId,
      subPlanId: Number.isFinite(subPlanId as number) ? (subPlanId as number) : null,
      subjectId: Number.isFinite(subjectId as number) ? (subjectId as number) : null,
      classTypeId: Number.isFinite(classTypeId as number) ? (classTypeId as number) : null,
      academicYearStart,
      kursNumber: normalizedCourseNumber,
      semestr: normalizedSemestr
    })

    // Составляем массив количества студентов в том же порядке, что и seriesGroups
    const seriesGroupStudentCounts: Array<number | null> = []
    const linkedAudiences = await getSeriesAudienceSelections(idNum)
    for (const audience of linkedAudiences) {
      seriesGroups.push(audience.name)
      seriesGroupIds.push(audience.id)
      seriesGroupStudentCounts.push(
        audience.effectiveMemberCount
          ?? audience.plannedMemberCount
          ?? audience.actualMemberCount
          ?? audience.memberCount
          ?? audience.expectedCount
          ?? null
      )
    }
    const planLoadLinksResult = await pool.request()
      .input('series_id', sql.Int, idNum)
      .query(`
        SELECT
          link.nfirm,
          link.educ_plan_id,
          educ_plan.Name_Plan AS educ_plan_name,
          link.sub_plan_id,
          link.comp_term_id,
          component.CodOrderID AS cod_order_id,
          link.subject_id,
          link.class_type_id,
          link.year_enter,
          link.num_term,
          link.hours_per_week,
          link.weeks_count,
          component.Fk_Spec_Treat AS special_treatment_id,
          link.audience_id
        FROM ${MSU_SCHED}.x_Series_PlanLoad AS link
        LEFT JOIN dbo.Comp_Term AS component
          ON component.NFirm = link.nfirm
         AND component.PrK_Comp_Term = link.comp_term_id
        LEFT JOIN dbo.Educ_Plan AS educ_plan
          ON educ_plan.NFirm = link.nfirm AND educ_plan.PrK_Plan = link.educ_plan_id
        WHERE link.series_id = @series_id
        ORDER BY link.comp_term_id, link.class_type_id;
      `)
    const planLoads: CommonSeriesPlanLoadInput[] = (planLoadLinksResult.recordset ?? []).map((link: any) => ({
      nfirm: Number(link.nfirm),
      subPlanId: Number(link.sub_plan_id),
      compTermId: Number(link.comp_term_id),
      codOrderId: Number(link.cod_order_id),
      subjectId: Number(link.subject_id),
      classTypeId: Number(link.class_type_id),
      yearEnter: Number(link.year_enter),
      numTerm: Number(link.num_term),
      hoursPerWeek: Number(link.hours_per_week),
      weeksCount: Number(link.weeks_count),
      specialTreatmentId: link.special_treatment_id == null ? null : Number(link.special_treatment_id),
      audienceId: link.audience_id == null ? null : Number(link.audience_id)
    }))

    const roomLabelById = new Map<number, string>()
    const uniqueRoomIds = Array.from(
      new Set(
        (lessonsRes.recordset || [])
          .map((r: any) => r.room_id == null ? null : Number(r.room_id))
          .filter((roomId: number | null): roomId is number => Number.isFinite(roomId ?? NaN) && (roomId ?? 0) > 0)
      )
    )

    await Promise.all(uniqueRoomIds.map(async (roomId) => {
      try {
        const label = await resolveRoomLabelById(roomId, facultyId ?? undefined)
        if (label) roomLabelById.set(roomId, label)
      } catch (roomLabelError) {
        console.warn('Failed to resolve room label', { roomId, roomLabelError })
      }
    }))

    const lessons: LessonRecord[] = (lessonsRes.recordset || []).map((r: any) => {
      const roomId = r.room_id == null ? null : Number(r.room_id)
      const savedRoomName = typeof r.room_name === 'string' ? r.room_name.trim() : ''
      const manualOverrideMask = r.manual_override_mask == null ? 0 : Number(r.manual_override_mask)
      const hasManualAudienceOverride = Boolean(r.is_manual_override) && (manualOverrideMask & 4) === 4
      let factAudiences: Array<{ id: number; name: string }> = []
      try {
        const parsed = JSON.parse(String(r.audiences_json ?? '[]'))
        if (Array.isArray(parsed)) {
          factAudiences = parsed
            .map((audience: any) => ({
              id: Number(audience?.id),
              name: String(audience?.name ?? '').trim()
            }))
            .filter((audience: { id: number; name: string }) =>
              Number.isFinite(audience.id) && audience.id > 0 && Boolean(audience.name)
            )
        }
      } catch {
        factAudiences = []
      }
      const factAudienceIds = factAudiences.map((audience) => audience.id)
      const factAudienceNames = factAudiences.map((audience) => audience.name)
      const shouldInheritSeriesAudience = factAudienceIds.length === 0 && !hasManualAudienceOverride
      const lesson: LessonRecord = {
        id: String(r.id),
        rowVersion: rowVersionToHex(r.row_version),
        date: toIsoDate(r.startDt),
        startTime: toHHmm(r.startDt),
        endTime: toHHmm(r.endDt),
        academicHours: r.academic_hours == null ? null : Number(r.academic_hours),
        subject: subjectName,
        lessonType: classTypeLabel(r.classType_id == null ? classTypeId : Number(r.classType_id)),
        prepods: prepodsBySchedule.get(String(r.id)) ?? [],
        auditoriya: savedRoomName || (roomId == null ? '' : (roomLabelById.get(roomId) ?? `Ауд. #${roomId}`)),
        roomId,
        groups: [...(shouldInheritSeriesAudience ? seriesGroups : factAudienceNames)],
        audienceIds: [...(shouldInheritSeriesAudience ? seriesGroupIds : factAudienceIds)],
        comment: typeof r.comment === 'string' ? r.comment : null,
        lockMask: r.lock_mask == null ? 0 : Number(r.lock_mask),
        isManualOverride: Boolean(r.is_manual_override),
        manualOverrideMask,
        manualOverrideAt: r.manual_override_at ? new Date(r.manual_override_at).toISOString() : null
        ,
        seriesSlotId: r.series_slot_id == null ? null : Number(r.series_slot_id),
        occurrenceNo: r.occurrence_no == null ? null : Number(r.occurrence_no),
        plannedDayOfWeek: r.planned_day_of_week == null ? null : Number(r.planned_day_of_week),
        plannedSlotIndex: r.planned_slot_index == null ? null : Number(r.planned_slot_index),
        isCancelled: Boolean(r.is_cancelled)
      }

      const templateSlot = findTemplateSlotForLesson(lesson, templateSlots)
      if (!lesson.isManualOverride && templateSlot?.auditoriya) {
        lesson.auditoriya = templateSlot.auditoriya
        lesson.roomId = templateSlot.roomId ?? lesson.roomId ?? null
      }

      return lesson
    })

    return {
      series: {
        id: String(row.series_id),
        rowVersion: rowVersionToHex(row.series_row_version),
        name: seriesName,
        subject: subjectName,
        course: courseLabelFromNumber(kursNumber),
        year: yearStr,
        semester: semesterLabel,
        lessonType: lessonTypeLabel,
        hours: String(row.hoursLoad ?? ''),

        timetableId: Number.isFinite(timetableId as number) ? (timetableId as number) : null,
        timetableName: typeof row.timetable_name === 'string' && row.timetable_name.trim() ? row.timetable_name.trim() : null,
        educPlanId: Number.isFinite(educPlanId as number) ? (educPlanId as number) : null,
        educPlanName: academicContext?.plan_name ?? null,
        subPlanId: Number.isFinite(subPlanId as number) ? (subPlanId as number) : null,
        contextSubPlanId,
        subPlanName: subPlanSummary?.subPlanName ?? academicContext?.subplan_name ?? null,
        subPlanNumber: subPlanSummary?.subPlanNumber ?? null,
        studentCount: subPlanSummary?.studentCount ?? null,
        typeBusinessId: Number.isFinite(typeBusinessId as number) ? (typeBusinessId as number) : null,
        educationLevelId: educationLevelResolution.status === 'resolved'
          ? educationLevelResolution.educationLevelId
          : null,
        educationLevelName: educationLevelResolution.status === 'resolved'
          ? educationLevelResolution.educationLevelName
          : null,
        formEducId: academicContext?.form_id ?? storedFormId,
        formEducName: academicContext?.form_name?.trim() || null,
        facultetId: facultyId,
        kursNumber: Number.isFinite(kursNumber as number) ? (kursNumber as number) : null,
        academicYearStart,
        semestr,
        subjectId: Number.isFinite(subjectId as number) ? (subjectId as number) : null,
        classTypeId: Number.isFinite(classTypeId as number) ? (classTypeId as number) : null,
        componentWeeksCount: componentLoad?.weeksCount ?? null,
        componentTotalHours: componentLoad?.totalHours ?? null,
        componentHoursPerWeek: componentLoad?.hoursPerWeek ?? null,
        prepods: seriesPrepods.map((teacher) => teacher.name),
        prepodIds: seriesPrepods.map((teacher) => teacher.id),
        audiences: linkedAudiences,
        groups: seriesGroups,
        groupIds: seriesGroupIds,
        groupStudentCounts: seriesGroupStudentCounts,
        weeksCount: metaRow?.weeks_count == null ? null : Number(metaRow.weeks_count),
        startDate: metaRow?.start_date ? toIsoDate(metaRow.start_date) : null,
        endDate: metaRow?.end_date ? toIsoDate(metaRow.end_date) : null,
        bellScheduleId: metaRow?.bellSchema_id == null ? null : Number(metaRow.bellSchema_id),
        defaultRoomId: row.default_room_id == null ? null : Number(row.default_room_id),
        defaultRoomName: typeof row.default_room_name === 'string' && row.default_room_name.trim()
          ? row.default_room_name.trim()
          : null,
        startWeek: parsedStartWeek ?? (hasExplicitWeekPattern ? 1 : legacyWeekPattern?.startWeek ?? null),
        skipWeeks: parsedSkipWeeks ?? (hasExplicitWeekPattern ? 0 : legacyWeekPattern?.skipWeeks ?? null),
        weekParity: parsedWeekParity,
        planLoads,
        timetableAcademicYearStart: yearStartFromTimetable,
        navigationLoads: (planLoadLinksResult.recordset ?? []).map((link) => ({
          educPlanId: Number(link.educ_plan_id),
          educPlanName: typeof link.educ_plan_name === 'string' ? link.educ_plan_name.trim() : null,
          nfirm: Number(link.nfirm),
          numTerm: Number(link.num_term),
          yearEnter: Number(link.year_enter),
          compTermId: Number(link.comp_term_id),
          classTypeId: Number(link.class_type_id)
        }))
      },
      lessons,
      templateSlots,
      loadError: null
    }
  } catch (error) {
    console.error('loadSeriesForEdit DB error:', error)
    return {
      series: {
        id: seriesId,
        name: '',
        subject: '',
        course: '',
        year: '',
        semester: '',
        lessonType: '',
        hours: '',
        timetableId: null,
        educPlanId: null,
        subPlanId: null,
        subPlanName: null,
        typeBusinessId: null,
        educationLevelId: null,
        educationLevelName: null,
        formEducId: null,
        kursNumber: null,
        academicYearStart: null,
        semestr: null,
        subjectId: null,
        classTypeId: null,
        prepods: [],
        prepodIds: [],
        groups: [],
        groupIds: [],
        weeksCount: null,
        startDate: null,
        endDate: null,
        bellScheduleId: null,
        startWeek: null,
        skipWeeks: null,
        weekParity: null
      },
      lessons: [],
      templateSlots: [],
      loadError: error instanceof Error ? error.message : 'Не удалось загрузить занятие из базы данных'
    }
  } finally {
    console.log(
      `[series:${seriesId}] loadSeriesForEdit total: ${(performance.now() - startedAt).toFixed(1)} ms`
    )
  }
}

export async function checkLessonPlacementAction(
  seriesId: string,
  input: LessonPlacementInput
): Promise<PlacementCheck> {
  const seriesIdNumber = parseId(seriesId)
  if (!Number.isFinite(seriesIdNumber)) {
    return {
      allowed: false,
      violations: [{
        ruleCode: 'INVALID_INTERVAL',
        severity: 'hard',
        message: 'Некорректный ID занятия.',
        resourceIds: [],
        conflictingScheduleIds: [],
        penalty: 0
      }]
    }
  }

  const startDt = toDateTime(input.date, input.startTime)
  const endDt = toDateTime(input.date, input.endTime)
  if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime()) || endDt <= startDt) {
    return buildPlacementCheck({
      startDt,
      endDt,
      roomId: input.roomId,
      roomName: input.roomName,
      teacherIds: [],
      audienceIds: input.audienceIds ?? [],
      listenerCount: null,
      roomCapacity: null,
      conflicts: []
    })
  }

  const pool = await getDbPool()
  const teacherNames = Array.from(new Set(
    (input.prepods ?? [])
      .map((name) => normalizeTeacherName(name))
      .filter(Boolean)
  ))
  const teacherNamesXml = `<teachers>${teacherNames
    .map((name) => `<teacher name="${escapeXmlAttribute(name)}" />`)
    .join('')}</teachers>`

  const teacherResult = await pool
    .request()
    .input('teacher_names_xml', sql.NVarChar(sql.MAX), teacherNamesXml)
    .query(`
      DECLARE @teacher_document XML = CONVERT(XML, @teacher_names_xml);

      SELECT DISTINCT prepod.id
      FROM @teacher_document.nodes('/teachers/teacher') AS teacher(node)
      INNER JOIN ${MSU_SCHED}.Prepod AS prepod
        ON LOWER(LTRIM(RTRIM(prepod.[Name])))
         = LOWER(LTRIM(RTRIM(teacher.node.value('(@name)[1]', 'NVARCHAR(150)'))));
    `)

  const requestedScheduleId = Number(input.scheduleId)
  let scheduleId: number | null = null
  if (Number.isSafeInteger(requestedScheduleId) && requestedScheduleId > 0) {
    const ownershipResult = await pool
      .request()
      .input('schedule_id', sql.Int, requestedScheduleId)
      .input('series_id', sql.Int, seriesIdNumber)
      .query(`
        SELECT TOP (1) id
        FROM ${MSU_SCHED}.Schedule
        WHERE id = @schedule_id
          AND series_id = @series_id;
      `)
    scheduleId = ownershipResult.recordset?.[0]?.id == null
      ? null
      : Number(ownershipResult.recordset[0].id)
  }

  return checkPlacement({
    scheduleId,
    seriesId: seriesIdNumber,
    timetableId: null,
    startDt,
    endDt,
    roomId: input.roomId,
    roomName: input.roomName,
    teacherIds: (teacherResult.recordset ?? []).map((row: any) => Number(row.id)),
    audienceIds: input.audienceIds ?? [],
    facultyId: input.facultyId,
    listenerCountFallback: input.listenerCount,
    roomCapacityFallback: input.roomCapacity
  }, pool)
}

export async function saveSeriesEdits(seriesId: string, data: SeriesEditorData) {
  const idNum = parseId(seriesId)
  if (!Number.isFinite(idNum)) {
    return { success: false, message: 'Некорректный ID занятия' }
  }

  let actor: Awaited<ReturnType<typeof authorize>>
  try {
    actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'series', id: idNum }
    })
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Недостаточно прав для изменения занятия.'
    }
  }

  const pool = await getDbPool()
  const tx = pool.transaction()
  await tx.begin()

  try {
    const beforeJson = await getSeriesAuditSnapshot(tx, idNum)
    if (!beforeJson) {
      throw new Error(`Занятие ID ${idNum} не найдено.`)
    }
    const beforeSnapshot = JSON.parse(beforeJson) as { timetable_id?: number | null }
    const auditTimetableId = Number(beforeSnapshot.timetable_id)
    const persistedSeriesContextResult = await tx.request()
      .input('series_id', sql.Int, idNum)
      .query(`
        SELECT timetable_id, educplan_id
        FROM ${MSU_SCHED}.Series WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @series_id;
      `)
    const authoritativeTimetableId = Number(persistedSeriesContextResult.recordset?.[0]?.timetable_id)
    const authoritativeEducPlanId = Number(persistedSeriesContextResult.recordset?.[0]?.educplan_id)
    if (!Number.isSafeInteger(authoritativeTimetableId) || authoritativeTimetableId <= 0) {
      throw new Error('У существующего занятия не указано расписание.')
    }
    if (!Number.isSafeInteger(authoritativeEducPlanId) || authoritativeEducPlanId <= 0) {
      throw new Error('У существующего занятия не указан учебный план.')
    }

    const bellSchemaIds = [
      data.series.bellScheduleId,
      ...(data.templateSlots ?? []).map((slot) => slot.bellSchemaId)
    ].filter((value): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0)
    await assertBellSchemasBelongToTimetable(authoritativeTimetableId, bellSchemaIds)

    const academicYearStart = Number(data.series.academicYearStart)
    const courseNumber = Number(data.series.kursNumber)
    const semesterNumber = Number(data.series.semestr)
    const termDates = await getTermDates({
      planId: authoritativeEducPlanId,
      yearStudy: academicYearStart,
      term: (courseNumber - 1) * 2 + semesterNumber
    })
    if (!termDates.success) {
      throw new Error(`Не удалось определить учебный период: ${termDates.message}`)
    }
    const startDate = data.series.startDate || termDates.startDate
    const endDate = data.series.endDate || termDates.endDate
    const calculatedWeeks = calculatePeriodWeeks(startDate, endDate)
    const weeksCount = data.series.weeksCount == null ? (calculatedWeeks ?? 0) : Number(data.series.weeksCount)
    if (!calculatedWeeks || !Number.isInteger(weeksCount) || weeksCount <= 0 || weeksCount !== calculatedWeeks) {
      throw new Error('Период занятия должен содержать корректные даты и согласованное количество недель.')
    }
    const outsideSlot = findTemplateSlotOutsidePeriod(data.templateSlots, weeksCount)
    if (outsideSlot) {
      throw new Error(`Размещение серии №${outsideSlot.index + 1} выходит за новый период: недели ${outsideSlot.startWeek}–${outsideSlot.endWeek}, доступно ${weeksCount}. Сначала измените или удалите это размещение.`)
    }
    assertActiveLessonsInsidePeriod(data.lessons, startDate, endDate)

    const expectedSeriesRowVersion = requireExpectedRowVersion(data.series.rowVersion, 'Series')
    const expectedLessonVersions = (data.expectedLessonVersions ?? []).map((entry) => ({
      id: Number(entry.id),
      rowVersion: rowVersionToHex(entry.rowVersion)
    }))
    if (expectedLessonVersions.some((entry) => (
      !Number.isSafeInteger(entry.id)
      || entry.id <= 0
      || entry.id > 2_147_483_647
      || !entry.rowVersion
    ))) {
      throw new Error('ROW_VERSION_REQUIRED:Schedule')
    }

    let planLoadsForSave = data.series.planLoads
    if (data.series.planLoads) {
      const existingLinksResult = await tx.request()
        .input('series_id', sql.Int, idNum)
        .query(`
          SELECT
            nfirm,
            sub_plan_id,
            comp_term_id,
            subject_id,
            class_type_id,
            year_enter,
            num_term,
            hours_per_week,
            weeks_count,
            audience_id
          FROM ${MSU_SCHED}.x_Series_PlanLoad WITH (UPDLOCK, HOLDLOCK)
          WHERE series_id = @series_id
        `)

      const existingLinks = (existingLinksResult.recordset ?? []).map((row: any) => ({
        nfirm: Number(row.nfirm),
        subPlanId: Number(row.sub_plan_id),
        compTermId: Number(row.comp_term_id),
        subjectId: Number(row.subject_id),
        classTypeId: Number(row.class_type_id),
        yearEnter: Number(row.year_enter),
        numTerm: Number(row.num_term),
        hoursPerWeek: Number(row.hours_per_week),
        weeksCount: Number(row.weeks_count),
        audienceId: row.audience_id == null ? null : Number(row.audience_id)
      }))
      planLoadsForSave = await resolvePlanLoadAudienceAssignments(tx, {
        timetableId: authoritativeTimetableId,
        educPlanId: authoritativeEducPlanId,
        planLoads: data.series.planLoads
      })
      if (!planLoadsForSave.length) {
        throw new Error('В занятии не осталось ни одной плановой нагрузки.')
      }
      const planLoadsToValidate = selectPlanLoadsRequiringValidation(planLoadsForSave, existingLinks)
      const planLoadsValidationError = await validatePlanLoadsForScheduling(tx, {
        educPlanId: authoritativeEducPlanId,
        planLoads: planLoadsToValidate
      })
      if (planLoadsValidationError) throw new Error(planLoadsValidationError)
      const assignmentsValidationError = await validatePlanLoadAudienceAssignments(tx, {
        educPlanId: authoritativeEducPlanId,
        planLoads: planLoadsToValidate
      })
      if (assignmentsValidationError) throw new Error(assignmentsValidationError)
      await lockSeriesPlanLoadAssignments(tx, planLoadsForSave.map((planLoad) => ({
        timetableId: authoritativeTimetableId,
        facultyId: planLoad.nfirm,
        educPlanId: authoritativeEducPlanId,
        subPlanId: planLoad.subPlanId,
        compTermId: planLoad.compTermId,
        subjectId: planLoad.subjectId,
        classTypeId: planLoad.classTypeId,
        yearEnter: planLoad.yearEnter,
        numTerm: planLoad.numTerm
      })))
    }

    const metadataColumns = await getSeriesMetadataColumns()

    // 1) Обновляем Series. Плановый объём и hoursLoad не меняем при редактировании периода.
    const templateApplyMode = data.templateApplyMode ?? 'manual-list'
    const shouldDeleteMissing = true
    const classTypeId = getClassTypeId(data.series.lessonType)
    const nextSeriesName = buildSeriesName(data.series.subject, data.series.lessonType, data.series.name)
    const lessonTeacherNames = Array.from(
      new Set(
        (data.lessons || [])
          .flatMap((lesson) => lesson.prepods || [])
          .map((teacherName) => normalizeTeacherName(teacherName))
          .filter(Boolean)
      )
    )
    const resolvedTeachers = await ensureTeacherRefs(tx, data.series.prepods, data.series.prepodIds)
    const resolvedLessonTeachers = await ensureTeacherRefs(tx, lessonTeacherNames, null)
    const normalizedSeriesTeacherIds = resolvedTeachers.teacherIds
    const mainSeriesTeacherId = normalizedSeriesTeacherIds[0] ?? null
    const teacherIdMap = new Map<string, number>([
      ...resolvedTeachers.teacherIdMap,
      ...resolvedLessonTeachers.teacherIdMap
    ])
    const updateSeriesReq = tx
      .request()
      .input('id', sql.Int, idNum)
      .input('Name', sql.NVarChar(200), nextSeriesName)
      .input('classType_id', sql.Int, classTypeId)
      .input('subject_id', sql.Int, data.series.subjectId ?? null)
      .input('prepod_id', sql.Int, mainSeriesTeacherId)
      .input('timetable_id', sql.Int, authoritativeTimetableId)
      .input('educplan_id', sql.Int, authoritativeEducPlanId)
      .input('expected_row_version', sql.VarBinary(8), expectedSeriesRowVersion)

    const optionalAssignments: string[] = []

    if (metadataColumns.kurs) {
      updateSeriesReq.input('kurs', sql.Int, data.series.kursNumber ?? null)
      optionalAssignments.push('kurs = COALESCE(@kurs, kurs)')
    }

    if (metadataColumns.formEducId) {
      updateSeriesReq.input('form_educ_id', sql.Int, data.series.formEducId ?? null)
      optionalAssignments.push('form_educ_id = COALESCE(@form_educ_id, form_educ_id)')
    }

    if (metadataColumns.educYearStart) {
      updateSeriesReq.input('educ_year_start', sql.Int, data.series.academicYearStart ?? null)
      optionalAssignments.push('educ_year_start = COALESCE(@educ_year_start, educ_year_start)')
    }

    const updateSeriesResult = await updateSeriesReq.query(
      `
        UPDATE ${MSU_SCHED}.Series
        SET Name = @Name,
            classType_id = COALESCE(@classType_id, classType_id),
            subject_id = COALESCE(@subject_id, subject_id),
            prepod_id = @prepod_id,
            timetable_id = COALESCE(@timetable_id, timetable_id),
            educplan_id = COALESCE(@educplan_id, educplan_id)${optionalAssignments.length ? `,\n            ${optionalAssignments.join(',\n            ')}` : ''}
        OUTPUT INSERTED.row_version AS row_version
        WHERE id = @id
          AND row_version = @expected_row_version
      `
    )
    if (!rowVersionToHex(updateSeriesResult.recordset?.[0]?.row_version)) {
      throwRowVersionConflict('Series')
    }

    await tx.request().input('series_id', sql.Int, idNum).query(`
      IF OBJECT_ID(N'${MSU_SCHED}.x_Prepod_Series', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.x_Prepod_Series
        WHERE series_id = @series_id;
      END
    `)

    if (normalizedSeriesTeacherIds.length) {
      const seriesTeacherValuesSql = normalizedSeriesTeacherIds.map((id) => `(${id})`).join(',')
      await tx.request().input('series_id', sql.Int, idNum).query(`
        IF OBJECT_ID(N'${MSU_SCHED}.x_Prepod_Series', N'U') IS NOT NULL
        BEGIN
          INSERT INTO ${MSU_SCHED}.x_Prepod_Series (series_id, prepod_id)
          SELECT DISTINCT @series_id, v.prepod_id
          FROM (VALUES ${seriesTeacherValuesSql}) AS v(prepod_id);
        END
      `)
    }

    const resolvedTemplateSlots = await enrichTemplateSlotsWithResolvedRooms(
      data.templateSlots ?? [],
      data.series.facultetId ?? null
    )

    await ensureScheduleRoomRefs(tx, [
      data.series.defaultRoomId,
      ...resolvedTemplateSlots.map((slot) => slot.roomId),
      ...(data.lessons ?? []).map((lesson) => Number(lesson.roomId))
    ])

    await syncSeriesTemplate(tx, {
      seriesId: idNum,
      template: data.templateSlots || data.series.groups || data.series.weeksCount || data.series.startDate || data.series.endDate || data.series.bellScheduleId || data.series.defaultRoomId != null || data.series.defaultRoomName || data.series.startWeek != null || data.series.skipWeeks != null
        ? {
            weeksCount,
            startDate,
            endDate,
            bellScheduleId: data.series.bellScheduleId ?? null,
            defaultRoomId: data.series.defaultRoomId ?? null,
            defaultRoomName: data.series.defaultRoomName ?? null,
            startWeek: data.series.startWeek ?? 1,
            skipWeeks: data.series.skipWeeks ?? 0,
            weekParity: data.series.weekParity ?? 'all',
            slots: resolvedTemplateSlots,
            groups: data.series.groups ?? [],
            groupIds: data.series.groupIds ?? [],
            facultetId: data.series.facultetId ?? null,
            kursNumber: data.series.kursNumber ?? null
          }
        : null
    })

    if (!data.series.planLoads) {
      await syncSeriesAudiences(tx, {
        seriesId: idNum,
        audienceIds: data.series.audiences?.map((audience) => audience.id) ?? [],
        fallbackGroups: (data.series.groups ?? []).map((groupName, index) => ({
          facultyId: data.series.facultetId ?? 0,
          groupId: Number(data.series.groupIds?.[index] ?? 0),
          groupName
        })).filter((group) => Number.isFinite(group.groupId) && group.groupId > 0 && group.groupName)
      })
    }

    // 2) Все занятия серии синхронизируем одним пакетным SQL-запросом.
    // Раньше на каждое занятие выполнялось до трех отдельных round-trip к SQL Server:
    // UPDATE/INSERT Schedule, DELETE x_Schedule_Prepod и INSERT x_Schedule_Prepod.
    const lessonsPayload = (data.lessons || []).map((lesson, rowNumber) => {
      const rawLessonId = String(lesson.id ?? '').trim()
      const parsedLessonId = /^\d+$/.test(rawLessonId) ? Number(rawLessonId) : NaN
      const lessonSpecificTeacherIds = normalizeTeacherIds(
        (lesson.prepods || []).map((teacherName) => teacherIdMap.get(normalizeTeacherName(teacherName)) ?? NaN)
      )
      const lessonTeacherIds = lessonSpecificTeacherIds.length
        ? lessonSpecificTeacherIds
        : normalizedSeriesTeacherIds
      const nextIsManualOverride = templateApplyMode === 'template-overwrite'
        ? false
        : Boolean(lesson.isManualOverride)
      const nextIsCancelled = templateApplyMode === 'template-overwrite'
        ? false
        : Boolean(lesson.isCancelled)
      const lessonAudienceIds = normalizeTeacherIds(
        lesson.audienceIds != null
          ? lesson.audienceIds
          : (data.series.audiences ?? []).map((audience) => audience.id)
      )

      return {
        rowNumber,
        existingId: Number.isSafeInteger(parsedLessonId) && parsedLessonId > 0 && parsedLessonId <= 2_147_483_647
          ? parsedLessonId
          : null,
        expectedRowVersion: Number.isSafeInteger(parsedLessonId) && parsedLessonId > 0 && parsedLessonId <= 2_147_483_647
          ? rowVersionToHex(lesson.rowVersion)
          : null,
        startDt: `${String(lesson.date ?? '').slice(0, 10)}T${String(lesson.startTime ?? '').slice(0, 5)}:00`,
        endDt: `${String(lesson.date ?? '').slice(0, 10)}T${String(lesson.endTime ?? '').slice(0, 5)}:00`,
        prepodId: lessonTeacherIds[0] ?? mainSeriesTeacherId,
        roomId: resolveRoomIdForLesson(lesson, resolvedTemplateSlots),
        roomName: String(lesson.auditoriya ?? '').trim() || null,
        paraNum: resolveParaNumForLesson(lesson, resolvedTemplateSlots),
        isManualOverride: nextIsManualOverride,
        manualOverrideMask: nextIsManualOverride ? Number(lesson.manualOverrideMask ?? 0) : 0,
        seriesSlotId: lesson.seriesSlotId == null ? null : Number(lesson.seriesSlotId),
        occurrenceNo: lesson.occurrenceNo == null ? null : Number(lesson.occurrenceNo),
        plannedDayOfWeek: lesson.plannedDayOfWeek == null ? null : Number(lesson.plannedDayOfWeek),
        plannedSlotIndex: lesson.plannedSlotIndex == null ? null : Number(lesson.plannedSlotIndex),
        isCancelled: nextIsCancelled,
        comment: String(lesson.comment ?? '').trim() || null,
        lockMask: Math.max(0, Math.trunc(Number(lesson.lockMask) || 0)),
        teacherIds: lessonTeacherIds,
        audienceIds: lessonAudienceIds
      }
    })

    if (planLoadsForSave) {
      await deleteSeriesPlanLoadLinks(tx, idNum)
      for (const planLoad of planLoadsForSave) {
        await upsertSeriesPlanLoadLink(tx, {
          seriesId: idNum,
          timetableId: authoritativeTimetableId,
          facultyId: planLoad.nfirm,
          educPlanId: authoritativeEducPlanId,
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
      }
      await syncSeriesAudiences(tx, {
        seriesId: idNum,
        audienceIds: normalizeTeacherIds([
          ...(data.series.audiences?.map((audience) => audience.id) ?? []),
          ...(data.series.planLoads?.flatMap((planLoad) => planLoad.sourceAudienceIds ?? []) ?? [])
        ])
      })
    }

    for (const lesson of lessonsPayload) {
      const start = new Date(lesson.startDt)
      const end = new Date(lesson.endDt)
      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
        throw new Error('Некорректные дата или время занятия')
      }
      if (lesson.existingId != null && !lesson.expectedRowVersion) {
        throw new Error('ROW_VERSION_REQUIRED:Schedule')
      }
    }

    const lessonsXml = `<lessons>${lessonsPayload.map((lesson) => `
      <lesson
        rowNumber="${lesson.rowNumber}"
        existingId="${lesson.existingId ?? ''}"
        expectedRowVersion="${lesson.expectedRowVersion ?? ''}"
        startDt="${escapeXmlAttribute(lesson.startDt)}"
        endDt="${escapeXmlAttribute(lesson.endDt)}"
        prepodId="${lesson.prepodId ?? ''}"
        roomId="${lesson.roomId}"
        roomName="${escapeXmlAttribute(lesson.roomName)}"
        paraNum="${lesson.paraNum ?? ''}"
        isManualOverride="${lesson.isManualOverride ? 1 : 0}"
        manualOverrideMask="${lesson.manualOverrideMask}"
        seriesSlotId="${lesson.seriesSlotId ?? ''}"
        occurrenceNo="${lesson.occurrenceNo ?? ''}"
        plannedDayOfWeek="${lesson.plannedDayOfWeek ?? ''}"
        plannedSlotIndex="${lesson.plannedSlotIndex ?? ''}"
        isCancelled="${lesson.isCancelled ? 1 : 0}"
        comment="${escapeXmlAttribute(lesson.comment)}"
        lockMask="${lesson.lockMask}"
      ><teachers>${lesson.teacherIds.map((teacherId) => `<teacher id="${teacherId}" />`).join('')}</teachers><audiences>${lesson.audienceIds.map((audienceId) => `<audience id="${audienceId}" />`).join('')}</audiences></lesson>
    `).join('')}</lessons>`
    const expectedLessonVersionsXml = `<versions>${expectedLessonVersions.map((entry) => `
      <version
        id="${entry.id}"
        rowVersion="${entry.rowVersion}"
      />
    `).join('')}</versions>`

    const scheduleSyncResult = await tx
      .request()
      .input('series_id', sql.Int, idNum)
      .input('classType_id', sql.Int, classTypeId)
      .input('template_safe', sql.Bit, templateApplyMode === 'template-safe')
      .input('full_overwrite', sql.Bit, templateApplyMode === 'template-overwrite')
      .input('should_delete_missing', sql.Bit, shouldDeleteMissing)
      .input('lessons_xml', sql.NVarChar(sql.MAX), lessonsXml)
      .input('expected_versions_xml', sql.NVarChar(sql.MAX), expectedLessonVersionsXml)
      .query(`
        SET NOCOUNT ON;
        SET XACT_ABORT ON;

        DECLARE @Incoming TABLE (
          row_number INT NOT NULL PRIMARY KEY,
          existing_id INT NULL,
          expected_row_version BINARY(8) NULL,
          startDt DATETIME2(0) NULL,
          endDt DATETIME2(0) NULL,
          prepod_id INT NULL,
          room_id INT NOT NULL,
          room_name NVARCHAR(200) NULL,
          paraNum INT NULL,
          is_manual_override BIT NOT NULL,
          manual_override_mask INT NOT NULL,
          series_slot_id INT NULL,
          occurrence_no INT NULL,
          planned_day_of_week INT NULL,
          planned_slot_index INT NULL,
          is_cancelled BIT NOT NULL,
          [comment] NVARCHAR(1000) NULL,
          lock_mask INT NOT NULL,
          teacher_ids_xml XML NULL,
          audience_ids_xml XML NULL
        );

        DECLARE @lessons_document XML;
        SET @lessons_document = CONVERT(XML, @lessons_xml);

        INSERT INTO @Incoming (
          row_number,
          existing_id,
          expected_row_version,
          startDt,
          endDt,
          prepod_id,
          room_id,
          room_name,
          paraNum,
          is_manual_override,
          manual_override_mask,
          series_slot_id,
          occurrence_no,
          planned_day_of_week,
          planned_slot_index,
          is_cancelled,
          [comment],
          lock_mask,
          teacher_ids_xml,
          audience_ids_xml
        )
        SELECT
          CONVERT(INT, payload.node.value('(@rowNumber)[1]', 'NVARCHAR(20)')),
          CONVERT(INT, NULLIF(payload.node.value('(@existingId)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(BINARY(8), NULLIF(payload.node.value('(@expectedRowVersion)[1]', 'NVARCHAR(16)'), N''), 2),
          CONVERT(DATETIME2(0), payload.node.value('(@startDt)[1]', 'NVARCHAR(30)'), 126),
          CONVERT(DATETIME2(0), payload.node.value('(@endDt)[1]', 'NVARCHAR(30)'), 126),
          CONVERT(INT, NULLIF(payload.node.value('(@prepodId)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(INT, payload.node.value('(@roomId)[1]', 'NVARCHAR(20)')),
          NULLIF(LTRIM(RTRIM(payload.node.value('(@roomName)[1]', 'NVARCHAR(200)'))), N''),
          CONVERT(INT, NULLIF(payload.node.value('(@paraNum)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(BIT, payload.node.value('(@isManualOverride)[1]', 'NVARCHAR(5)')),
          CONVERT(INT, payload.node.value('(@manualOverrideMask)[1]', 'NVARCHAR(20)')),
          CONVERT(INT, NULLIF(payload.node.value('(@seriesSlotId)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(INT, NULLIF(payload.node.value('(@occurrenceNo)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(INT, NULLIF(payload.node.value('(@plannedDayOfWeek)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(INT, NULLIF(payload.node.value('(@plannedSlotIndex)[1]', 'NVARCHAR(20)'), N'')),
          CONVERT(BIT, payload.node.value('(@isCancelled)[1]', 'NVARCHAR(5)')),
          NULLIF(LTRIM(RTRIM(payload.node.value('(@comment)[1]', 'NVARCHAR(1000)'))), N''),
          CONVERT(INT, payload.node.value('(@lockMask)[1]', 'NVARCHAR(20)')),
          payload.node.query('teachers'),
          payload.node.query('audiences')
        FROM @lessons_document.nodes('/lessons/lesson') AS payload(node);

        UPDATE incoming
        SET series_slot_id = slotRow.id
        FROM @Incoming AS incoming
        INNER JOIN ${MSU_SCHED}.SeriesSlot AS slotRow
          ON slotRow.series_id = @series_id
         AND slotRow.day_of_week = incoming.planned_day_of_week
         AND slotRow.slot_index = incoming.planned_slot_index
        WHERE incoming.series_slot_id IS NULL
          AND incoming.occurrence_no IS NOT NULL;

        DECLARE @ExpectedVersions TABLE (
          schedule_id INT NOT NULL PRIMARY KEY,
          expected_row_version BINARY(8) NOT NULL
        );

        DECLARE @expected_versions_document XML;
        SET @expected_versions_document = CONVERT(XML, @expected_versions_xml);

        INSERT INTO @ExpectedVersions (schedule_id, expected_row_version)
        SELECT
          CONVERT(INT, payload.node.value('(@id)[1]', 'NVARCHAR(20)')),
          CONVERT(BINARY(8), payload.node.value('(@rowVersion)[1]', 'NVARCHAR(16)'), 2)
        FROM @expected_versions_document.nodes('/versions/version') AS payload(node);

        IF EXISTS (
          SELECT 1
          FROM @Incoming
          WHERE startDt IS NULL OR endDt IS NULL OR endDt <= startDt
        )
        BEGIN
          RAISERROR(N'Некорректные дата или время занятия', 16, 1);
          RETURN;
        END;

        IF EXISTS (
          SELECT existing_id
          FROM @Incoming
          WHERE existing_id IS NOT NULL
          GROUP BY existing_id
          HAVING COUNT(*) > 1
        )
        BEGIN
          RAISERROR(N'В списке занятий найден повторяющийся ID', 16, 1);
          RETURN;
        END;

        IF EXISTS (
          SELECT 1
          FROM @Incoming
          WHERE existing_id IS NOT NULL
            AND expected_row_version IS NULL
        )
        BEGIN
          THROW 51020, N'ROW_VERSION_REQUIRED:Schedule', 1;
        END;

        IF EXISTS (
          SELECT 1
          FROM @ExpectedVersions AS expected
          LEFT JOIN ${MSU_SCHED}.Schedule AS current_row WITH (UPDLOCK, HOLDLOCK)
            ON current_row.id = expected.schedule_id
           AND current_row.series_id = @series_id
          WHERE current_row.id IS NULL
             OR current_row.row_version <> expected.expected_row_version
        )
        BEGIN
          THROW 51021, N'ROW_VERSION_CONFLICT:Schedule', 1;
        END;

        IF EXISTS (
          SELECT 1
          FROM ${MSU_SCHED}.Schedule AS current_row WITH (UPDLOCK, HOLDLOCK)
          WHERE current_row.series_id = @series_id
            AND NOT EXISTS (
              SELECT 1
              FROM @ExpectedVersions AS expected
              WHERE expected.schedule_id = current_row.id
            )
        )
        BEGIN
          THROW 51022, N'ROW_VERSION_CONFLICT:ScheduleCollection', 1;
        END;

        IF EXISTS (
          SELECT 1
          FROM @Incoming AS incoming
          LEFT JOIN @ExpectedVersions AS expected
            ON expected.schedule_id = incoming.existing_id
           AND expected.expected_row_version = incoming.expected_row_version
          WHERE incoming.existing_id IS NOT NULL
            AND expected.schedule_id IS NULL
        )
        BEGIN
          THROW 51023, N'ROW_VERSION_CONFLICT:ScheduleSnapshot', 1;
        END;

        DECLARE @Resolved TABLE (
          row_number INT NOT NULL PRIMARY KEY,
          schedule_id INT NOT NULL UNIQUE
        );

        MERGE ${MSU_SCHED}.Schedule WITH (HOLDLOCK) AS target
        USING @Incoming AS source
          ON target.series_id = @series_id
         AND target.id = source.existing_id
        WHEN MATCHED
          AND NOT (
            @template_safe = 1
            AND (
              ISNULL(target.is_manual_override, 0) = 1
              OR ISNULL(target.is_cancelled, 0) = 1
            )
          )
        THEN UPDATE SET
          startDt = source.startDt,
          endDt = source.endDt,
          classType_id = COALESCE(@classType_id, target.classType_id),
          prepod_id = source.prepod_id,
          room_id = source.room_id,
          room_name = source.room_name,
          paraNum = source.paraNum,
          is_manual_override = source.is_manual_override,
          manual_override_mask = source.manual_override_mask,
          series_slot_id = source.series_slot_id,
          occurrence_no = source.occurrence_no,
          is_cancelled = source.is_cancelled,
          [comment] = source.[comment],
          lock_mask = source.lock_mask,
          updated_at = SYSUTCDATETIME(),
          manual_override_at = CASE
            WHEN source.is_manual_override = 1 THEN SYSDATETIME()
            ELSE NULL
          END
        WHEN NOT MATCHED BY TARGET
        THEN INSERT (
          series_id,
          prepod_id,
          classType_id,
          room_id,
          room_name,
          paraNum,
          startDt,
          endDt,
          is_manual_override,
          manual_override_mask,
          manual_override_at,
          series_slot_id,
          occurrence_no,
          is_cancelled,
          [comment],
          lock_mask,
          updated_at
        )
        VALUES (
          @series_id,
          source.prepod_id,
          COALESCE(@classType_id, 1),
          source.room_id,
          source.room_name,
          source.paraNum,
          source.startDt,
          source.endDt,
          source.is_manual_override,
          source.manual_override_mask,
          CASE WHEN source.is_manual_override = 1 THEN SYSDATETIME() ELSE NULL END,
          source.series_slot_id,
          source.occurrence_no,
          source.is_cancelled,
          source.[comment],
          source.lock_mask,
          SYSUTCDATETIME()
        )
        OUTPUT source.row_number, INSERTED.id
        INTO @Resolved (row_number, schedule_id);

        -- Пропущенные безопасным режимом индивидуальные/отменённые появления
        -- не попадают в OUTPUT MERGE. Возвращаем их идентичность в итоговый
        -- снимок; входные значения для них уже взяты из фактической строки.
        INSERT INTO @Resolved (row_number, schedule_id)
        SELECT incoming.row_number, incoming.existing_id
        FROM @Incoming AS incoming
        WHERE incoming.existing_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM @Resolved AS resolved
            WHERE resolved.row_number = incoming.row_number
          );

        IF OBJECT_ID(N'${MSU_SCHED}.x_Schedule_Prepod', N'U') IS NOT NULL
        BEGIN
          DELETE links
          FROM ${MSU_SCHED}.x_Schedule_Prepod AS links
          INNER JOIN @Resolved AS resolved
            ON resolved.schedule_id = links.schedule_id;

          INSERT INTO ${MSU_SCHED}.x_Schedule_Prepod (schedule_id, prepod_id)
          SELECT DISTINCT
            resolved.schedule_id,
            CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)'))
          FROM @Resolved AS resolved
          INNER JOIN @Incoming AS incoming
            ON incoming.row_number = resolved.row_number
          CROSS APPLY incoming.teacher_ids_xml.nodes('/teachers/teacher') AS teacher(node)
          WHERE CONVERT(INT, teacher.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;
        END;

        DELETE links
        FROM ${MSU_SCHED}.x_Schedule_Audience AS links
        INNER JOIN @Resolved AS resolved
          ON resolved.schedule_id = links.schedule_id;

        INSERT INTO ${MSU_SCHED}.x_Schedule_Audience (
          schedule_id,
          audience_id,
          role_type,
          is_inherited,
          updated_at
        )
        SELECT DISTINCT
          resolved.schedule_id,
          CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)')),
          N'participant',
          CASE WHEN incoming.is_manual_override = 1
                    AND (incoming.manual_override_mask & 4) = 4
               THEN 0 ELSE 1 END,
          SYSUTCDATETIME()
        FROM @Resolved AS resolved
        INNER JOIN @Incoming AS incoming
          ON incoming.row_number = resolved.row_number
        CROSS APPLY incoming.audience_ids_xml.nodes('/audiences/audience') AS audience(node)
        WHERE CONVERT(INT, audience.node.value('(@id)[1]', 'NVARCHAR(20)')) > 0;

        -- Строки, исчезнувшие из нового снимка, обрабатываются по режиму:
        -- * полная перезапись удаляет всё отсутствующее;
        -- * безопасное сохранение удаляет только обычные шаблонные появления,
        --   но сохраняет индивидуально изменённые и отменённые появления;
        -- * ручной список может физически удалить только дополнительные занятия,
        --   не связанные с SeriesSlot. Плановое удаление хранится как is_cancelled=1.
        IF @should_delete_missing = 1
        BEGIN
          DECLARE @ToDelete TABLE (schedule_id INT NOT NULL PRIMARY KEY);

          INSERT INTO @ToDelete (schedule_id)
          SELECT s.id
          FROM ${MSU_SCHED}.Schedule AS s
          WHERE s.series_id = @series_id
            AND NOT EXISTS (
              SELECT 1
              FROM @Resolved AS resolved
              WHERE resolved.schedule_id = s.id
            )
            AND (
              @full_overwrite = 1
              OR (
                @template_safe = 1
                AND ISNULL(s.is_manual_override, 0) = 0
                AND ISNULL(s.is_cancelled, 0) = 0
              )
              OR (
                @template_safe = 0
                AND @full_overwrite = 0
                AND s.series_slot_id IS NULL
              )
            );

          IF OBJECT_ID(N'${MSU_SCHED}.x_Schedule_Prepod', N'U') IS NOT NULL
          BEGIN
            DELETE links
            FROM ${MSU_SCHED}.x_Schedule_Prepod AS links
            INNER JOIN @ToDelete AS deleted
              ON deleted.schedule_id = links.schedule_id;
          END;

          IF OBJECT_ID(N'${MSU_SCHED}.Schedule_Prepod', N'U') IS NOT NULL
          BEGIN
            DELETE links
            FROM ${MSU_SCHED}.Schedule_Prepod AS links
            INNER JOIN @ToDelete AS deleted
              ON deleted.schedule_id = links.schedule_id;
          END;

          DELETE s
          FROM ${MSU_SCHED}.Schedule AS s
          INNER JOIN @ToDelete AS deleted
            ON deleted.schedule_id = s.id;
        END;

        SELECT row_number, schedule_id
        FROM @Resolved
        ORDER BY row_number;
      `)

    const placementValidationIds = new Set(
      (data.placementValidationLessonIds ?? []).map((value) => String(value))
    )
    const validateAllTemplatePlacements = templateApplyMode !== 'manual-list'
    const capacityWarnings = new Set<string>()
    if (validateAllTemplatePlacements || placementValidationIds.size > 0) {
      const resolvedScheduleIdByRow = new Map<number, number>(
        (scheduleSyncResult.recordset ?? []).map((row: any) => [
          Number(row.row_number),
          Number(row.schedule_id)
        ])
      )

      for (const lesson of lessonsPayload) {
        if (lesson.isCancelled) continue
        const sourceLessonId = String(data.lessons[lesson.rowNumber]?.id ?? '')
        const resolvedScheduleId = resolvedScheduleIdByRow.get(lesson.rowNumber)
        const shouldValidate = validateAllTemplatePlacements
          ? resolvedScheduleId != null
          : placementValidationIds.has(sourceLessonId)
        if (!shouldValidate) continue

        if (!resolvedScheduleId) {
          throw new Error('Не удалось проверить размещение изменённого занятия.')
        }

        const placementCheck = await checkPlacement({
          scheduleId: resolvedScheduleId,
          seriesId: idNum,
          timetableId: authoritativeTimetableId,
          startDt: new Date(lesson.startDt),
          endDt: new Date(lesson.endDt),
          roomId: lesson.roomId,
          roomName: lesson.roomName,
          teacherIds: lesson.teacherIds,
          audienceIds: lesson.audienceIds,
          facultyId: data.series.facultetId
        }, tx)

        collectRoomCapacityWarnings(capacityWarnings, placementCheck)
        if (!placementCheck.allowed) {
          throw new Error(placementCheck.violations
            .filter((violation) => violation.severity === 'hard')
            .map((violation) => violation.message)
            .join('\n'))
        }
      }
    }

    const afterJson = await getSeriesAuditSnapshot(tx, idNum)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: Number.isSafeInteger(auditTimetableId) && auditTimetableId > 0
        ? auditTimetableId
        : null,
      entityType: 'Series',
      entityId: idNum,
      operation: 'UPDATE',
      reason: data.templateApplyMode === 'template-overwrite'
        ? 'Полная перезапись занятий шаблоном'
        : data.templateApplyMode === 'template-safe'
          ? 'Сохранение шаблона с сохранением ручных изменений'
          : 'Редактирование занятия и его проведений',
      beforeJson,
      afterJson
    })

    await tx.commit()
    return { success: true, message: 'Занятие сохранено', capacityWarnings: [...capacityWarnings] }
  } catch (error) {
    await tx.rollback()
    console.error('saveSeriesEdits error:', error)
    const rowVersionFailure = parseRowVersionFailure(error)
    if (rowVersionFailure?.code === ROW_VERSION_CONFLICT) {
      return {
        success: false,
        code: ROW_VERSION_CONFLICT,
        conflictEntity: rowVersionFailure.entity,
        message: 'Занятие или его проведения были изменены после открытия страницы.'
      }
    }
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка сохранения занятия' }
  }
}

export async function deleteSeries(seriesId: string): Promise<{ success: boolean; message: string }> {
  const idNum = parseId(seriesId)
  if (!Number.isFinite(idNum)) {
    return { success: false, message: 'Некорректный ID занятия' }
  }

  let actor: Awaited<ReturnType<typeof authorize>>
  try {
    actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'series', id: idNum }
    })
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Недостаточно прав для удаления занятия.'
    }
  }

  try {
    const occupancyPool = await getSchedTmpDbPool()
    const capability = await occupancyPool.request().query(`
      SELECT CASE WHEN COL_LENGTH(N'dbo.Loads', N'source_series_id') IS NULL THEN 0 ELSE 1 END AS installed;
    `)
    if (Number(capability.recordset[0]?.installed) === 1) {
      const linkedLoad = await occupancyPool.request()
        .input('series_id', sql.Int, idNum)
        .query(`SELECT TOP (1) load_pool_id FROM dbo.Loads WHERE source_series_id = @series_id;`)
      if (linkedLoad.recordset.length) {
        return {
          success: false,
          message: 'Занятие передано в аудиторный фонд. Сначала уберите его из всех связанных пулов в окне синхронизации, затем повторите удаление.'
        }
      }
    }
  } catch (error) {
    console.error('deleteSeries occupancy link check error:', error)
    return {
      success: false,
      message: 'Не удалось проверить связь занятия с аудиторным фондом. Удаление остановлено, чтобы не оставить устаревшую занятость.'
    }
  }

  const pool = await getDbPool()
  const tx = pool.transaction()
  await tx.begin()

  try {
    const beforeJson = await getSeriesAuditSnapshot(tx, idNum)
    if (!beforeJson) {
      throw new Error(`Занятие ID ${idNum} не найдено.`)
    }
    const beforeSnapshot = JSON.parse(beforeJson) as { timetable_id?: number | null }

    const scheduleIdsRes = await tx
      .request()
      .input('series_id', sql.Int, idNum)
      .query(`SELECT id FROM ${MSU_SCHED}.Schedule WHERE series_id = @series_id`)

    const scheduleIds = (scheduleIdsRes.recordset || [])
      .map((row: any) => Number(row.id))
      .filter((id: number) => Number.isFinite(id) && id > 0)

    if (scheduleIds.length) {
      const valuesSql = scheduleIds.map((id) => `(${id})`).join(',')

      await tx.request().query(`
        IF OBJECT_ID(N'${MSU_SCHED}.x_Schedule_Prepod', N'U') IS NOT NULL
        BEGIN
          DELETE sp
          FROM ${MSU_SCHED}.x_Schedule_Prepod sp
          INNER JOIN (VALUES ${valuesSql}) AS keep_ids(id) ON keep_ids.id = sp.schedule_id;
        END

        IF OBJECT_ID(N'${MSU_SCHED}.Schedule_Prepod', N'U') IS NOT NULL
        BEGIN
          DELETE sp
          FROM ${MSU_SCHED}.Schedule_Prepod sp
          INNER JOIN (VALUES ${valuesSql}) AS keep_ids(id) ON keep_ids.id = sp.schedule_id;
        END
      `)
    }

    await tx.request().input('series_id', sql.Int, idNum).query(`
      IF OBJECT_ID(N'${MSU_SCHED}.x_Series_Group', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.x_Series_Group
        WHERE series_id = @series_id;
      END

      IF OBJECT_ID(N'${MSU_SCHED}.Series_Group', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.Series_Group
        WHERE series_id = @series_id;
      END
    `)

    await tx.request().input('series_id', sql.Int, idNum).query(`
      DELETE FROM ${MSU_SCHED}.Schedule
      WHERE series_id = @series_id;
    `)

    await tx.request().input('series_id', sql.Int, idNum).query(`
      IF OBJECT_ID(N'${MSU_SCHED}.x_Prepod_Series', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.x_Prepod_Series
        WHERE series_id = @series_id;
      END

      IF OBJECT_ID(N'${MSU_SCHED}.Prepod_Series', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.Prepod_Series
        WHERE series_id = @series_id;
      END
    `)

    await tx.request().input('series_id', sql.Int, idNum).query(`
      IF OBJECT_ID(N'${MSU_SCHED}.SeriesSlot', N'U') IS NOT NULL
      BEGIN
        DELETE FROM ${MSU_SCHED}.SeriesSlot
        WHERE series_id = @series_id;
      END
    `)

    await tx.request().input('id', sql.Int, idNum).query(`
      DELETE FROM ${MSU_SCHED}.Series
      WHERE id = @id;
    `)

    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: beforeSnapshot.timetable_id == null ? null : Number(beforeSnapshot.timetable_id),
      entityType: 'Series',
      entityId: idNum,
      operation: 'DELETE',
      reason: 'Удаление занятия и его проведений',
      beforeJson,
      afterJson: null
    })

    await tx.commit()
    return { success: true, message: 'Занятие удалено' }
  } catch (error) {
    await tx.rollback()
    console.error('deleteSeries error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка удаления занятия' }
  }
}
