'use server'

import { getDbPool } from '@/lib/db'
import { readFile } from 'fs/promises'
import sql from 'mssql'
import path from 'path'
import { authorize } from '@/lib/auth/authorization'
import {
  parseRowVersionFailure,
  requireExpectedRowVersion,
  ROW_VERSION_CONFLICT,
  rowVersionToHex,
  throwRowVersionConflict
} from '@/lib/row-version'
import {
  appendScheduleAuditEvent,
  getTimetableAuditSnapshot
} from '@/lib/schedule-audit'
import { buildEducPlanCoverageExplanation, loadPlanFlowCoverageSummary, loadPlanFlows } from '@/lib/load-plan-flows'
import type { EducPlanCoverageExplanation } from '@/lib/plan-flow-types'
import { isoDateOnly } from '@/lib/date-only'
import { fetchBellSchemes } from '@/lib/bell-schemes'

const MSU_SCHED = 'msu_sched.dbo'
let fetchActiveEducPlansSql: string | null = null
let getTermDatesSql: string | null = null
let setWorkingTimetableSql: string | null = null
const planFlowCoverageRequests = new Map<string, ReturnType<typeof loadPlanFlowCoverageSummary>>()
const APP_QUERY_MARKER = '-- APP_QUERY_START'

function loadPlanFlowCoverageSummaryShared(
  input: Parameters<typeof loadPlanFlowCoverageSummary>[0]
): ReturnType<typeof loadPlanFlowCoverageSummary> {
  const key = [
    input.timetableId,
    input.facultyId,
    input.educPlanId,
    input.academicYearStart,
    input.kurs,
    input.semestr
  ].join('|')
  const existing = planFlowCoverageRequests.get(key)
  if (existing) return existing

  let request: ReturnType<typeof loadPlanFlowCoverageSummary>
  request = loadPlanFlowCoverageSummary(input).finally(() => {
    if (planFlowCoverageRequests.get(key) === request) planFlowCoverageRequests.delete(key)
  })
  planFlowCoverageRequests.set(key, request)
  return request
}

async function getFetchActiveEducPlansSql(): Promise<string> {
  if (process.env.NODE_ENV !== 'production') {
    return readFile(path.join(process.cwd(), 'sql', 'fetch_active_educ_plans.sql'), 'utf8')
  }

  if (!fetchActiveEducPlansSql) {
    fetchActiveEducPlansSql = await readFile(path.join(process.cwd(), 'sql', 'fetch_active_educ_plans.sql'), 'utf8')
  }

  return fetchActiveEducPlansSql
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

async function getSetWorkingTimetableSql(): Promise<string> {
  const load = async () => {
    const source = await readFile(path.join(process.cwd(), 'sql', 'set_working_timetable.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) {
      throw new Error(`В sql/set_working_timetable.sql отсутствует маркер ${APP_QUERY_MARKER}`)
    }
    return source.slice(markerIndex + APP_QUERY_MARKER.length)
  }

  if (process.env.NODE_ENV !== 'production') return load()
  if (!setWorkingTimetableSql) setWorkingTimetableSql = await load()
  return setWorkingTimetableSql
}

export type TimetableStatus = 'draft' | 'active' | 'archived'
export type Semestr = 1 | 2

function parseSemestr(value: unknown): Semestr {
  const raw = String(value ?? '').trim().toLowerCase()
  if (raw === '1' || raw.includes('перв') || raw.includes('осен')) return 1
  if (raw === '2' || raw.includes('втор') || raw.includes('весен')) return 2
  const n = Number.parseInt(raw, 10)
  return n === 1 ? 1 : 2
}

export interface TimetableRow {
  id: number
  name: string
  description?: string | null
  facultetId: number
  academicYear: string
  semestr: Semestr
  startDate: string
  endDate: string
  status: TimetableStatus
  isWorking: boolean
  workingSelectedAt: string | null
  createdAt: string
  updatedAt: string
  rowVersion: string
}

export type TimetableListResult =
  | { success: true; rows: TimetableRow[] }
  | { success: false; rows: []; message: string }

export interface TimetableDetails extends TimetableRow {
  description: string | null
  educPlanId?: number | null
  nFirm?: number | null
  facultyName?: string | null
}

export interface UpdateTimetableInput {
  name: string
  description?: string
  educPlanId?: number | null
  academicYear: string
  semestr: Semestr
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  status: TimetableStatus
  expectedRowVersion: string
}

export interface TimetableSeriesRow {
  id: string
  name: string
  classTypeId: number | null
  hoursLoad: number | null
  createdAt: string | null
  lessonsCount: number
}

export interface StudyPlanOption {
  id: number
  name: string
  fkType: number | null
  fkFormEduc: number | null
  planClosed: boolean | null
}

export interface EducPlanListRow {
  id: number
  name: string
  educationLevelId: number | null
  educationLevelName: string | null
  typeId: number | null
  typeName: string | null
  typeShortName: string | null
  formId: number | null
  formName: string | null
  formShortName: string | null
  standartGeneration: number | null
  standartName: string | null
  standartNameShort: string | null
  activeStudentsCnt: number
}

export interface CreateTimetableInput {
  nFirm: number
  name: string
  description?: string
  academicYear: string
  semestr: Semestr
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  bellSchemeIds?: number[]
  defaultBellSchemeId?: number | null
}

export type NewTimetableBellSchemeOption = { id: number; name: string }

export async function getNewTimetableBellSchemes(nFirmInput: number): Promise<NewTimetableBellSchemeOption[]> {
  const nFirm = parseId(nFirmInput)
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  const facultetId = await resolveMsuFacultetIdByNFirm(nFirm)
  if (!facultetId) return []
  try {
    await authorize({ permission: 'schedule.edit', resource: { type: 'faculty', id: facultetId } })
    return (await fetchBellSchemes(false, facultetId)).map((scheme) => ({ id: scheme.id, name: scheme.name }))
  } catch {
    return []
  }
}

export type TimetableBellSchemeSetting = {
  id: number
  name: string
  selected: boolean
  isDefault: boolean
  sortOrder: number
}

export async function getTimetableBellSchemeSettings(timetableIdInput: number): Promise<{
  success: boolean
  configured: boolean
  message?: string
  schemes: TimetableBellSchemeSetting[]
}> {
  const timetableId = parseId(timetableIdInput)
  if (!Number.isFinite(timetableId) || timetableId <= 0) return { success: false, configured: false, schemes: [], message: 'Некорректное расписание' }
  await authorize({ permission: 'schedule.edit', resource: { type: 'timetable', id: timetableId } })
  const pool = await getDbPool()
  const capability = await pool.request().query(`SELECT CASE WHEN OBJECT_ID(N'msu_sched.dbo.TimetableBellSchema', N'U') IS NULL THEN 0 ELSE 1 END AS configured`)
  const configured = Boolean(capability.recordset?.[0]?.configured)
  if (!configured) return { success: true, configured: false, schemes: [], message: 'Примените sql/create_timetable_bell_schemas.sql.' }
  const result = await pool.request().input('timetable_id', sql.Int, timetableId).query(`
    SELECT bs.id, bs.[name],
           CASE WHEN link.bell_schema_id IS NULL THEN 0 ELSE 1 END AS selected,
           ISNULL(link.is_default, 0) AS is_default,
           ISNULL(link.sort_order, 2147483647) AS sort_order
    FROM msu_sched.dbo.Timetable AS t
    INNER JOIN msu_sched.dbo.BellSchema AS bs ON bs.facultet_id = t.facultet_id
    LEFT JOIN msu_sched.dbo.TimetableBellSchema AS link
      ON link.bell_schema_id = bs.id AND link.timetable_id = @timetable_id
    WHERE t.id = @timetable_id
    ORDER BY CASE WHEN link.bell_schema_id IS NULL THEN 1 ELSE 0 END, ISNULL(link.sort_order, 2147483647), bs.[name], bs.id;
  `)
  return {
    success: true,
    configured,
    schemes: (result.recordset ?? []).map((row: any) => ({
      id: Number(row.id),
      name: String(row.name ?? '').trim(),
      selected: Boolean(row.selected),
      isDefault: Boolean(row.is_default),
      sortOrder: Number(row.sort_order) || 0
    }))
  }
}

export async function saveTimetableBellSchemeSettings(input: {
  timetableId: number
  schemeIds: number[]
  defaultSchemeId: number | null
}): Promise<{ success: boolean; message: string }> {
  const timetableId = parseId(input.timetableId)
  const schemeIds = Array.from(new Set((input.schemeIds ?? []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)))
  const defaultSchemeId = input.defaultSchemeId == null ? null : Number(input.defaultSchemeId)
  if (!Number.isFinite(timetableId) || timetableId <= 0) return { success: false, message: 'Некорректное расписание' }
  if (defaultSchemeId != null && !schemeIds.includes(defaultSchemeId)) return { success: false, message: 'Схема по умолчанию должна входить в выбранный набор.' }
  const actor = await authorize({ permission: 'schedule.edit', resource: { type: 'timetable', id: timetableId } })
  const idsXml = `<schemes>${schemeIds.map((id, index) => `<scheme id="${id}" order="${index}" />`).join('')}</schemes>`
  const pool = await getDbPool()
  const tx = pool.transaction()
  await tx.begin()
  try {
    const beforeJson = await getTimetableAuditSnapshot(tx, timetableId)
    await tx.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('default_scheme_id', sql.Int, defaultSchemeId)
      .input('schemes_xml', sql.NVarChar(sql.MAX), idsXml)
      .query(`
        IF OBJECT_ID(N'msu_sched.dbo.TimetableBellSchema', N'U') IS NULL
          RAISERROR(N'Примените sql/create_timetable_bell_schemas.sql.', 16, 1);

        DECLARE @schemes TABLE (id INT NOT NULL PRIMARY KEY, sort_order INT NOT NULL);
        DECLARE @xml XML = CONVERT(XML, @schemes_xml);
        INSERT INTO @schemes(id, sort_order)
        SELECT node.value('@id', 'INT'), node.value('@order', 'INT')
        FROM @xml.nodes('/schemes/scheme') AS source(node);

        IF EXISTS (
          SELECT 1
          FROM @schemes s
          INNER JOIN msu_sched.dbo.BellSchema b ON b.id = s.id
          INNER JOIN msu_sched.dbo.Timetable t ON t.id = @timetable_id
          WHERE b.facultet_id <> t.facultet_id
        ) RAISERROR(N'Схема звонков принадлежит другому факультету.', 16, 1);
        IF EXISTS (SELECT 1 FROM @schemes s LEFT JOIN msu_sched.dbo.BellSchema b ON b.id = s.id WHERE b.id IS NULL)
          RAISERROR(N'Одна из схем звонков больше не существует.', 16, 1);

        DELETE FROM msu_sched.dbo.TimetableBellSchema WHERE timetable_id = @timetable_id;
        INSERT INTO msu_sched.dbo.TimetableBellSchema(timetable_id, bell_schema_id, is_default, sort_order)
        SELECT @timetable_id, id, CASE WHEN id = @default_scheme_id THEN 1 ELSE 0 END, sort_order
        FROM @schemes;
      `)
    const afterJson = await getTimetableAuditSnapshot(tx, timetableId)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId,
      entityType: 'Timetable',
      entityId: timetableId,
      operation: 'UPDATE',
      reason: 'Изменение доступных схем звонков расписания',
      beforeJson,
      afterJson
    })
    await tx.commit()
    return { success: true, message: 'Схемы звонков расписания сохранены.' }
  } catch (error) {
    try { await tx.rollback() } catch {}
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить схемы звонков.' }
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

function toIsoDate(value: any): string {
  return isoDateOnly(value) ?? ''
}

function toIsoDateOrNull(value: unknown): string | null {
  return isoDateOnly(value)
}

/**
 * Получает даты и длительность терма напрямую из dbo.Graph.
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
    if (!Number.isFinite(term) || term <= 0 || term > 40) {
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

    const startDate = toIsoDateOrNull(row.StartDate)
    const endDate = toIsoDateOrNull(row.EndDate)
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
    console.error('[timetable/getTermDates] error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Неизвестная ошибка'
    }
  }
}

function toIsoDateTime(value: any): string {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toISOString()
}

function toIsoDateTimeOrNull(value: any): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function parseId(value: unknown): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
  return Number.isFinite(n) ? n : NaN
}

async function resolveMsuFacultetIdByNFirm(nFirm: number): Promise<number | null> {
  const pool = await getDbPool()
  const res = await pool
    .request()
    .input('nFirm', sql.Int, nFirm)
    .query(
      `
      SELECT TOP 1 id
      FROM ${MSU_SCHED}.Facultet
      WHERE NFirm = @nFirm
      `
    )

  const id = Number(res.recordset?.[0]?.id)
  return Number.isFinite(id) && id > 0 ? id : null
}

export async function listTimetablesByFaculty(nFirm: number): Promise<TimetableListResult> {
  try {
    if (!Number.isFinite(nFirm) || nFirm <= 0) {
      return { success: false, rows: [], message: 'Некорректный факультет' }
    }

    const facultetId = await resolveMsuFacultetIdByNFirm(nFirm)
    if (!facultetId) {
      return { success: false, rows: [], message: `Факультет NFirm=${nFirm} не найден` }
    }

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('facultet_id', sql.Int, facultetId)
      .query(
        `
        SELECT
          t.id,
          t.name,
          t.facultet_id,
          t.academic_year,
          t.period_name,
          t.start_date,
          t.end_date,
          t.status,
          t.is_working,
          t.working_selected_at,
          t.created_at,
          t.updated_at,
          t.row_version
        FROM ${MSU_SCHED}.Timetable t
        WHERE t.facultet_id = @facultet_id
        ORDER BY t.academic_year DESC, t.period_name ASC, t.id DESC
        `
      )

    const rows = (res.recordset || []).map((r: any) => ({
      id: Number(r.id),
      name: String(r.name ?? ''),
      facultetId: Number(r.facultet_id),
      academicYear: String(r.academic_year ?? ''),
      semestr: parseSemestr(r.period_name),
      startDate: toIsoDate(r.start_date),
      endDate: toIsoDate(r.end_date),
      status: String(r.status ?? 'draft') as TimetableStatus,
      isWorking: Boolean(r.is_working),
      workingSelectedAt: toIsoDateTimeOrNull(r.working_selected_at),
      createdAt: toIsoDateTime(r.created_at),
      updatedAt: toIsoDateTime(r.updated_at),
      rowVersion: rowVersionToHex(r.row_version) ?? ''
    }))
    return { success: true, rows }
  } catch (error) {
    console.error('listTimetablesByFaculty DB error:', error)
    const rawMessage = error instanceof Error ? error.message : 'Неизвестная ошибка базы данных'
    const migrationMissing = /invalid column name\s+'?(is_working|working_selected_at)'?/i.test(rawMessage)
    return {
      success: false,
      rows: [],
      message: migrationMissing
        ? 'Не установлена миграция рабочего расписания. Выполните sql/update_timetable_working_context.sql в базе msu_sched.'
        : `Не удалось загрузить расписания: ${rawMessage}`
    }
  }
}

export interface EducPlanCoverageRow {
  educPlanId: number
  plannedStudentHours: number
  coveredStudentHours: number
  plannedGroupHours: number
  coveredGroupHours: number
  coveragePercent: number | null
  coverageReason: string | null
}

export interface WorkingTimetableCoverage {
  timetableId: number
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
  coverageReason: string | null
}

export async function setWorkingTimetable(input: {
  nFirm: number
  timetableId: number
}): Promise<{ success: boolean; message: string }> {
  try {
    const nFirm = parseId(input.nFirm)
    const timetableId = parseId(input.timetableId)
    if (!Number.isFinite(nFirm) || nFirm <= 0) {
      return { success: false, message: 'Некорректный факультет' }
    }
    if (!Number.isFinite(timetableId) || timetableId <= 0) {
      return { success: false, message: 'Некорректное расписание' }
    }

    const actor = await authorize({
      permission: 'schedule.set_working',
      resource: { type: 'timetable', id: timetableId }
    })

    const pool = await getDbPool()
    const tx = pool.transaction()
    await tx.begin()
    try {
      const beforeJson = await getTimetableAuditSnapshot(tx, timetableId)
      await tx
        .request()
        .input('faculty_nfirm', sql.Int, nFirm)
        .input('timetable_id', sql.Int, timetableId)
        .query(await getSetWorkingTimetableSql())
      const afterJson = await getTimetableAuditSnapshot(tx, timetableId)
      await appendScheduleAuditEvent(tx, {
        actor,
        timetableId,
        entityType: 'Timetable',
        entityId: timetableId,
        operation: 'SET_WORKING',
        reason: 'Назначение рабочего расписания факультета',
        beforeJson,
        afterJson
      })
      await tx.commit()
    } catch (error) {
      await tx.rollback()
      throw error
    }

    return {
      success: true,
      message: 'Рабочее расписание изменено. Сетка расписания и редакторы будут открывать его.'
    }
  } catch (error) {
    console.error('setWorkingTimetable DB error:', error)
    return {
      success: false,
      message: error instanceof Error ? error.message : 'Не удалось изменить рабочее расписание'
    }
  }
}

export async function createTimetable(input: CreateTimetableInput): Promise<{ success: boolean; message: string; id?: number }> {
  try {
    if (!Number.isFinite(input.nFirm) || input.nFirm <= 0) {
      return { success: false, message: 'Некорректный NFirm факультета' }
    }

    const facultetId = await resolveMsuFacultetIdByNFirm(input.nFirm)
    if (!facultetId) {
      return { success: false, message: `Факультет с NFirm=${input.nFirm} не найден в msu_sched.dbo.Facultet` }
    }

    const actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'faculty', id: facultetId }
    })

    const name = (input.name || '').trim()
    const academicYear = (input.academicYear || '').trim()
    const semestr = input.semestr
    const startDate = (input.startDate || '').trim()
    const endDate = (input.endDate || '').trim()
    const bellSchemeIds = Array.from(new Set((input.bellSchemeIds ?? []).map(Number).filter((value) => Number.isSafeInteger(value) && value > 0)))
    const defaultBellSchemeId = input.defaultBellSchemeId == null ? null : Number(input.defaultBellSchemeId)
    if (defaultBellSchemeId != null && !bellSchemeIds.includes(defaultBellSchemeId)) {
      return { success: false, message: 'Схема по умолчанию должна входить в выбранный набор.' }
    }

    if (!name) return { success: false, message: 'Название расписания обязательно' }
    if (!academicYear) return { success: false, message: 'Учебный год обязателен' }
    if (semestr !== 1 && semestr !== 2) return { success: false, message: 'Некорректный семестр' }
    if (!startDate || !endDate) return { success: false, message: 'Даты начала и окончания обязательны' }

    const pool = await getDbPool()
    const tx = pool.transaction()
    await tx.begin()
    try {
    const res = await tx
      .request()
      .input('name', sql.NVarChar(255), name)
      .input('description', sql.NText, input.description ?? null)
      .input('facultet_id', sql.Int, facultetId)
      .input('academic_year', sql.NVarChar(9), academicYear)
      .input('period_type', sql.NVarChar(20), 'semester')
      .input('period_name', sql.NVarChar(255), String(semestr))
      .input('start_date', sql.Date, startDate)
      .input('end_date', sql.Date, endDate)
      .input('status', sql.NVarChar(20), 'draft')
      .input('bell_schemes_xml', sql.NVarChar(sql.MAX), `<schemes>${bellSchemeIds.map((id, index) => `<scheme id="${id}" order="${index}" />`).join('')}</schemes>`)
      .input('default_bell_scheme_id', sql.Int, defaultBellSchemeId)
      .query(
        `
        DECLARE @make_working BIT =
          CASE
            WHEN EXISTS (
              SELECT 1
              FROM ${MSU_SCHED}.Timetable WITH (UPDLOCK, HOLDLOCK)
              WHERE facultet_id = @facultet_id
                AND is_working = 1
            ) THEN 0
            ELSE 1
          END;

        INSERT INTO ${MSU_SCHED}.Timetable
          (
            name,
            description,
            facultet_id,
            academic_year,
            period_type,
            period_name,
            start_date,
            end_date,
            status,
            is_working,
            working_selected_at
          )
        DECLARE @created TABLE (id int);

        OUTPUT INSERTED.id INTO @created(id)
        VALUES
          (
            @name,
            @description,
            @facultet_id,
            @academic_year,
            @period_type,
            @period_name,
            @start_date,
            @end_date,
            @status,
            @make_working,
            CASE WHEN @make_working = 1 THEN SYSUTCDATETIME() ELSE NULL END
          )
        `
      )

    const id = Number(res.recordset?.[0]?.id)
    if (!Number.isFinite(id)) {
      throw new Error('Не удалось получить ID созданного расписания')
    }

    const afterJson = await getTimetableAuditSnapshot(tx, id)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: id,
      entityType: 'Timetable',
      entityId: id,
      operation: 'CREATE',
      reason: 'Создание расписания',
      beforeJson: null,
      afterJson
    })
    await tx.commit()
    return { success: true, message: `Расписание создано (ID: ${id})`, id }
    } catch (error) {
      await tx.rollback()
      throw error
    }
  } catch (error) {
    console.error('createTimetable DB error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка создания расписания' }
  }
}

export async function getTimetableById(id: number): Promise<TimetableDetails | null> {
  try {
    const idNum = parseId(id)
    if (!Number.isFinite(idNum) || idNum <= 0) return null

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('id', sql.Int, idNum)
      .query(
        `
        SELECT TOP 1
          t.id,
          t.name,
          t.description,
          t.educplan_id,
          t.facultet_id,
          f.NFirm AS nfirm,
          ff.Firm_Name AS facultyName,
          t.academic_year,
          t.period_name,
          t.start_date,
          t.end_date,
          t.status,
          t.is_working,
          t.working_selected_at,
          t.created_at,
          t.updated_at,
          t.row_version
        FROM ${MSU_SCHED}.Timetable t
        LEFT JOIN ${MSU_SCHED}.Facultet f ON f.id = t.facultet_id
        LEFT JOIN dbo.Firm ff ON ff.NFirm = f.NFirm
        WHERE t.id = @id
        `
      )

    if (!res.recordset?.length) return null
    const r: any = res.recordset[0]

    return {
      id: Number(r.id),
      name: String(r.name ?? ''),
      description: r.description == null ? null : String(r.description),
      educPlanId: r.educplan_id == null ? null : Number(r.educplan_id),
      facultetId: Number(r.facultet_id),
      nFirm: r.nfirm == null ? null : Number(r.nfirm),
      facultyName: r.facultyName == null ? null : String(r.facultyName).trim() || null,
      academicYear: String(r.academic_year ?? ''),
      semestr: parseSemestr(r.period_name),
      startDate: toIsoDate(r.start_date),
      endDate: toIsoDate(r.end_date),
      status: String(r.status ?? 'draft') as TimetableStatus,
      isWorking: Boolean(r.is_working),
      workingSelectedAt: toIsoDateTimeOrNull(r.working_selected_at),
      createdAt: toIsoDateTime(r.created_at),
      updatedAt: toIsoDateTime(r.updated_at),
      rowVersion: rowVersionToHex(r.row_version) ?? ''
    }
  } catch (error) {
    console.error('getTimetableById DB error:', error)
    return null
  }
}

export async function updateTimetable(
  id: number,
  input: UpdateTimetableInput
): Promise<{
  success: boolean
  message: string
  rowVersion?: string
  code?: typeof ROW_VERSION_CONFLICT
  conflictEntity?: string
}>
{
  try {
    const idNum = parseId(id)
    if (!Number.isFinite(idNum) || idNum <= 0) return { success: false, message: 'Некорректный ID расписания' }

    const actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id: idNum }
    })

    const name = (input.name || '').trim()
    const academicYear = (input.academicYear || '').trim()
    const semestr = input.semestr
    const startDate = (input.startDate || '').trim()
    const endDate = (input.endDate || '').trim()
    const status = input.status
    const educPlanId = input.educPlanId == null ? null : parseId(input.educPlanId)
    const expectedRowVersion = requireExpectedRowVersion(input.expectedRowVersion, 'Timetable')

    if (!name) return { success: false, message: 'Название расписания обязательно' }
    if (!academicYear) return { success: false, message: 'Учебный год обязателен' }
    if (semestr !== 1 && semestr !== 2) return { success: false, message: 'Некорректный семестр' }
    if (!startDate || !endDate) return { success: false, message: 'Даты начала и окончания обязательны' }
    if (status !== 'draft' && status !== 'active' && status !== 'archived') {
      return { success: false, message: 'Некорректный статус' }
    }
    if (educPlanId != null && (!Number.isFinite(educPlanId) || educPlanId <= 0)) {
      return { success: false, message: 'Некорректный ID учебного плана' }
    }
    if (startDate > endDate) {
      return { success: false, message: 'Дата начала не может быть позже даты окончания' }
    }

    const pool = await getDbPool()
    const tx = pool.transaction()
    await tx.begin()
    try {
    const beforeJson = await getTimetableAuditSnapshot(tx, idNum)
    const updateResult = await tx
      .request()
      .input('id', sql.Int, idNum)
      .input('name', sql.NVarChar(255), name)
      .input('description', sql.NText, (input.description ?? '').trim() || null)
      .input('educplan_id', sql.Int, educPlanId)
      .input('academic_year', sql.NVarChar(9), academicYear)
      .input('period_type', sql.NVarChar(20), 'semester')
      .input('period_name', sql.NVarChar(255), String(semestr))
      .input('start_date', sql.Date, startDate)
      .input('end_date', sql.Date, endDate)
      .input('status', sql.NVarChar(20), status)
      .input('expected_row_version', sql.VarBinary(8), expectedRowVersion)
      .query(
        `
        IF @status = N'archived'
           AND EXISTS (
             SELECT 1
             FROM ${MSU_SCHED}.Timetable
             WHERE id = @id
               AND is_working = 1
           )
        BEGIN
          THROW 51002, N'Рабочее расписание нельзя отправить в архив. Сначала назначьте рабочим другое расписание.', 1;
        END;

        DECLARE @updated TABLE (row_version binary(8));

        UPDATE ${MSU_SCHED}.Timetable
        SET
          name = @name,
          description = @description,
          educplan_id = @educplan_id,
          academic_year = @academic_year,
          period_type = @period_type,
          period_name = @period_name,
          start_date = @start_date,
          end_date = @end_date,
          status = @status,
          updated_at = GETDATE()
        OUTPUT INSERTED.row_version INTO @updated(row_version)
        WHERE id = @id
          AND row_version = @expected_row_version

        SELECT row_version FROM @updated;

        `
      )

    const nextRowVersion = rowVersionToHex(updateResult.recordset?.[0]?.row_version)
    if (!nextRowVersion) {
      throwRowVersionConflict('Timetable')
    }

    const afterJson = await getTimetableAuditSnapshot(tx, idNum)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: idNum,
      entityType: 'Timetable',
      entityId: idNum,
      operation: status === 'archived' ? 'ARCHIVE' : 'UPDATE',
      reason: status === 'archived' ? 'Перевод расписания в архив' : 'Редактирование параметров расписания',
      beforeJson,
      afterJson
    })
    await tx.commit()
    return { success: true, message: 'Расписание сохранено', rowVersion: nextRowVersion }
    } catch (error) {
      await tx.rollback()
      throw error
    }
  } catch (error) {
    console.error('updateTimetable DB error:', error)
    const rowVersionFailure = parseRowVersionFailure(error)
    if (rowVersionFailure?.code === ROW_VERSION_CONFLICT) {
      return {
        success: false,
        code: ROW_VERSION_CONFLICT,
        conflictEntity: rowVersionFailure.entity,
        message: 'Данные расписания были изменены после открытия страницы.'
      }
    }
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка сохранения расписания' }
  }
}

export async function listSeriesByTimetable(timetableId: number): Promise<TimetableSeriesRow[]> {
  try {
    const idNum = parseId(timetableId)
    if (!Number.isFinite(idNum) || idNum <= 0) return []

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('timetable_id', sql.Int, idNum)
      .query(
        `
        SELECT
          s.id            AS id,
          s.Name          AS name,
          s.classType_id  AS classTypeId,
          s.hoursLoad     AS hoursLoad,
          s.created_at    AS createdAt,
          COUNT(sc.id)    AS lessonsCount
        FROM ${MSU_SCHED}.Series s
        LEFT JOIN ${MSU_SCHED}.Schedule sc ON sc.series_id = s.id
        WHERE s.timetable_id = @timetable_id
        GROUP BY
          s.id,
          s.Name,
          s.classType_id,
          s.hoursLoad,
          s.created_at
        ORDER BY s.id DESC
        `
      )

    return (res.recordset || []).map((r: any) => ({
      id: String(r.id),
      name: String(r.name ?? ''),
      classTypeId: r.classTypeId == null ? null : Number(r.classTypeId),
      hoursLoad: r.hoursLoad == null ? null : Number(r.hoursLoad),
      createdAt: toIsoDateTimeOrNull(r.createdAt),
      lessonsCount: Number(r.lessonsCount ?? 0)
    }))
  } catch (error) {
    console.error('listSeriesByTimetable DB error:', error)
    return []
  }
}

export async function listActiveStudyPlans(params: {
  nFirm: number
  yearStudy: number
  semester: 1 | 2
  fkType?: number | null
  fkFormEduc?: number | null
  educLevelId?: number | null
}): Promise<StudyPlanOption[]> {
  try {
    if (!Number.isFinite(params.nFirm) || params.nFirm <= 0) return []
    if (!Number.isFinite(params.yearStudy) || params.yearStudy <= 1900) return []
    if (params.semester !== 1 && params.semester !== 2) return []

    const pool = await getDbPool()
    // Для нового расписания нам нужен список планов через dbo.am_GetEducPlans.
    // В этой процедуре "любой" задаётся 0 (а не NULL) для Fk_Form_Educ/Fk_Type.
    const req = pool
      .request()
      .input('Nfirm', sql.Int, params.nFirm)
      .input('Year_Study', sql.Int, params.yearStudy)
      // Для расписания выбираем по семестру текущего учебного года.
      .input('Num_Term', sql.Int, params.semester)
      .input('Fk_Form_Educ', sql.Int, params.fkFormEduc ?? 0)
      .input('Fk_Type', sql.Int, params.fkType ?? 0)

    const res = await req.execute('dbo.am_GetEducPlans')

    return (res.recordset || [])
      .map((r: any) => {
        const id = Number(r.Plan_ID)
        if (!Number.isFinite(id)) return null
        return {
          id,
          name: String(r.Plan_Name ?? '').trim(),
          fkType: r.Fk_Type == null ? null : Number(r.Fk_Type),
          fkFormEduc: r.Fk_Form_Educ == null ? null : Number(r.Fk_Form_Educ),
          planClosed: r.Plan_Closed == null ? null : Boolean(r.Plan_Closed)
        } satisfies StudyPlanOption
      })
      .filter(Boolean) as StudyPlanOption[]
  } catch (error) {
    console.error('listActiveStudyPlans DB error:', error)
    return []
  }
}

type EducPlansForTimetableParams = {
  nFirm: number
  yearStudy: number
  numTerm: number
  fkFormEduc?: number | null
  fkType?: number | null
  educLevelId?: number | null
}

export async function listEducPlansForTimetable(params: EducPlansForTimetableParams): Promise<EducPlanListRow[]> {
  try {
    return await fetchEducPlansForTimetable(params)
  } catch (error) {
    console.error('listEducPlansForTimetable DB error:', error)
    return []
  }
}

async function fetchEducPlansForTimetable(params: EducPlansForTimetableParams): Promise<EducPlanListRow[]> {
  if (!Number.isFinite(params.nFirm) || params.nFirm <= 0) return []
  if (!Number.isFinite(params.yearStudy) || params.yearStudy <= 1900) return []
  if (!Number.isFinite(params.numTerm) || params.numTerm <= 0) return []

  const pool = await getDbPool()
  const req = pool
    .request()
    .input('Nfirm', sql.Int, params.nFirm)
    .input('Year_Study', sql.Int, params.yearStudy)
    .input('Num_Term', sql.Int, params.numTerm)
    // Процедура использует 0 для фильтра "любой", а не NULL
    .input('Fk_Form_Educ', sql.Int, params.fkFormEduc ?? 0)
    .input('Educ_Level', sql.Int, params.educLevelId ?? params.fkType ?? 0)

  const res = await req.query(await getFetchActiveEducPlansSql())

  return (res.recordset || [])
    .map((row: any) => {
      const id = Number(row.Plan_ID)
      if (!Number.isFinite(id) || id <= 0) return null
      const educLevelId = row.Educ_Level_ID == null ? null : Number(row.Educ_Level_ID)
      return {
        id,
        name: String(row.Plan_Name ?? '').trim(),
        educationLevelId: educLevelId,
        educationLevelName: row.Sched_Educ_Level_Name == null ? null : String(row.Sched_Educ_Level_Name).trim(),
        typeId: educLevelId,
        typeName: row.Sched_Educ_Level_Name == null ? null : String(row.Sched_Educ_Level_Name).trim(),
        typeShortName: row.Sched_Educ_Level_Short_Name == null ? null : String(row.Sched_Educ_Level_Short_Name).trim(),
        formId: row.Fk_Form_Educ == null ? null : Number(row.Fk_Form_Educ),
        formName: row.Sched_Form_Name == null ? null : String(row.Sched_Form_Name).trim(),
        formShortName: row.Sched_Form_Short_Name == null ? null : String(row.Sched_Form_Short_Name).trim(),
        standartGeneration: row.Standart_Generation == null ? null : Number(row.Standart_Generation),
        standartName: row.Standart_Name == null ? null : String(row.Standart_Name),
        standartNameShort: row.Standart_Name_Short == null ? null : String(row.Standart_Name_Short).trim(),
        activeStudentsCnt: row.ActiveStudentsCnt == null ? 0 : Number(row.ActiveStudentsCnt)
      } satisfies EducPlanListRow
    })
    .filter(Boolean) as EducPlanListRow[]
}

export async function loadEducPlanCoveragesForTimetable(params: {
  timetableId: number
  timetableName?: string | null
  facultyId: number
  facultyName?: string | null
  educPlanIds: number[]
  academicYearStart: number
  kurs: number
  semestr: Semestr
}): Promise<EducPlanCoverageRow[]> {
  const timetableId = Number(params.timetableId)
  const facultyId = Number(params.facultyId)
  const academicYearStart = Number(params.academicYearStart)
  const kurs = Number(params.kurs)
  const semestr = Number(params.semestr)
  const educPlanIds = Array.from(new Set(params.educPlanIds
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0)))

  if (!Number.isInteger(timetableId) || timetableId <= 0) return []
  if (!Number.isInteger(facultyId) || facultyId <= 0) return []
  if (!Number.isInteger(academicYearStart) || academicYearStart < 1900) return []
  if (!Number.isInteger(kurs) || kurs <= 0) return []
  if (semestr !== 1 && semestr !== 2) return []
  if (educPlanIds.length === 0) return []

  const results = new Array<EducPlanCoverageRow>(educPlanIds.length)
  let cursor = 0
  const workerCount = Math.min(2, educPlanIds.length)

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (cursor < educPlanIds.length) {
      const index = cursor++
      const educPlanId = educPlanIds[index]
      try {
        const summary = await loadPlanFlowCoverageSummaryShared({
          timetableId,
          timetableName: params.timetableName ?? '',
          facultyId,
          facultyName: params.facultyName ?? null,
          educPlanId,
          academicYearStart,
          kurs,
          semestr
        })
        results[index] = {
          educPlanId,
          ...summary
        }
      } catch (error) {
        console.error('Failed to load education plan coverage', { educPlanId, error })
        results[index] = {
          educPlanId,
          plannedStudentHours: 0,
          coveredStudentHours: 0,
          plannedGroupHours: 0,
          coveredGroupHours: 0,
          coveragePercent: null,
          coverageReason: 'coverage-load-failed'
        }
      }
    }
  }))

  return results
}

export async function loadEducPlanCoverageExplanation(params: {
  timetableId: number
  educPlanId: number
  subPlanId?: number | null
  academicYearStart: number
  kurs: number
  semestr: Semestr
}): Promise<EducPlanCoverageExplanation | null> {
  const timetableId = Number(params.timetableId)
  const educPlanId = Number(params.educPlanId)
  const academicYearStart = Number(params.academicYearStart)
  const kurs = Number(params.kurs)
  const semestr = Number(params.semestr)
  const subPlanId = params.subPlanId == null ? null : Number(params.subPlanId)

  if (!Number.isInteger(timetableId) || timetableId <= 0) return null
  if (!Number.isInteger(educPlanId) || educPlanId <= 0) return null
  if (!Number.isInteger(academicYearStart) || academicYearStart < 1900) return null
  if (!Number.isInteger(kurs) || kurs <= 0) return null
  if (semestr !== 1 && semestr !== 2) return null
  if (subPlanId != null && (!Number.isInteger(subPlanId) || subPlanId <= 0)) return null

  const timetable = await getTimetableById(timetableId)
  if (!timetable?.nFirm) return null

  const data = await loadPlanFlows({
    timetableId,
    timetableCreatedAt: timetable.createdAt,
    timetableName: timetable.name,
    facultyId: timetable.nFirm,
    facultyName: timetable.facultyName ?? null,
    educPlanId,
    academicYearStart,
    kurs,
    semestr
  })
  return buildEducPlanCoverageExplanation(data, subPlanId)
}

export async function loadWorkingTimetableCoverage(
  timetableIdInput: number
): Promise<WorkingTimetableCoverage | null> {
  const timetableId = Number(timetableIdInput)
  if (!Number.isInteger(timetableId) || timetableId <= 0) return null

  const timetable = await getTimetableById(timetableId)
  if (!timetable?.isWorking || !timetable.nFirm) return null

  const academicYearStart = Number.parseInt(timetable.academicYear.slice(0, 4), 10)
  if (!Number.isInteger(academicYearStart) || academicYearStart < 1900) return null

  const courses = [1, 2, 3, 4, 5, 6]
  const plansByCourse = await Promise.all(courses.map(async (kurs) => ({
    kurs,
    plans: await fetchEducPlansForTimetable({
      nFirm: timetable.nFirm as number,
      yearStudy: academicYearStart,
      numTerm: (kurs - 1) * 2 + timetable.semestr,
      educLevelId: 0,
      fkFormEduc: 0
    })
  })))
  const jobs = plansByCourse.flatMap(({ kurs, plans }) => plans.map((plan) => ({
    kurs,
    educPlanId: plan.id
  })))

  let plannedStudentHours = 0
  let coveredStudentHours = 0
  let coverageReason: string | null = null
  let hasFailedPlan = false
  let cursor = 0
  const workerCount = Math.min(2, jobs.length)

  await Promise.all(Array.from({ length: workerCount }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++]
      try {
        const summary = await loadPlanFlowCoverageSummaryShared({
          timetableId,
          timetableName: timetable.name,
          facultyId: timetable.nFirm as number,
          facultyName: timetable.facultyName ?? null,
          educPlanId: job.educPlanId,
          academicYearStart,
          kurs: job.kurs,
          semestr: timetable.semestr
        })
        plannedStudentHours += summary.plannedGroupHours
        coveredStudentHours += summary.coveredGroupHours
        coverageReason ??= summary.coverageReason
      } catch (error) {
        hasFailedPlan = true
        console.error('Failed to load working timetable coverage', { timetableId, ...job, error })
      }
    }
  }))

  return {
    timetableId,
    plannedStudentHours,
    coveredStudentHours,
    coveragePercent: !hasFailedPlan && plannedStudentHours > 0
      ? Math.round((coveredStudentHours / plannedStudentHours) * 100)
      : null,
    coverageReason: hasFailedPlan ? 'coverage-load-failed' : coverageReason
  }
}

export async function archiveTimetable(id: number): Promise<{ success: boolean; message: string }> {
  try {
    if (!Number.isFinite(id) || id <= 0) return { success: false, message: 'Некорректный ID расписания' }

    const actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id }
    })

    const pool = await getDbPool()
    const tx = pool.transaction()
    await tx.begin()
    try {
    const beforeJson = await getTimetableAuditSnapshot(tx, id)
    await tx
      .request()
      .input('id', sql.Int, id)
      .query(
        `
        IF EXISTS (
          SELECT 1
          FROM ${MSU_SCHED}.Timetable
          WHERE id = @id
            AND is_working = 1
        )
        BEGIN
          THROW 51002, N'Рабочее расписание нельзя отправить в архив. Сначала назначьте рабочим другое расписание.', 1;
        END;

        UPDATE ${MSU_SCHED}.Timetable
        SET status = 'archived', updated_at = GETDATE()
        WHERE id = @id
        `
      )

    const afterJson = await getTimetableAuditSnapshot(tx, id)
    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: id,
      entityType: 'Timetable',
      entityId: id,
      operation: 'ARCHIVE',
      reason: 'Перевод расписания в архив',
      beforeJson,
      afterJson
    })
    await tx.commit()
    return { success: true, message: 'Расписание отправлено в архив' }
    } catch (error) {
      await tx.rollback()
      throw error
    }
  } catch (error) {
    console.error('archiveTimetable DB error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка архивирования' }
  }
}

export async function deleteTimetable(id: number): Promise<{ success: boolean; message: string }> {
  try {
    if (!Number.isFinite(id) || id <= 0) return { success: false, message: 'Некорректный ID расписания' }

    const actor = await authorize({
      permission: 'schedule.edit',
      resource: { type: 'timetable', id }
    })

    const pool = await getDbPool()
    const tx = pool.transaction()
    await tx.begin()
    try {
    const beforeJson = await getTimetableAuditSnapshot(tx, id)
    await tx
      .request()
      .input('id', sql.Int, id)
      .query(
        `
        IF EXISTS (
          SELECT 1
          FROM ${MSU_SCHED}.Timetable
          WHERE id = @id
            AND is_working = 1
        )
        BEGIN
          THROW 51003, N'Рабочее расписание нельзя удалить. Сначала назначьте рабочим другое расписание.', 1;
        END;

        DELETE FROM ${MSU_SCHED}.Timetable
        WHERE id = @id
        `
      )

    await appendScheduleAuditEvent(tx, {
      actor,
      timetableId: id,
      entityType: 'Timetable',
      entityId: id,
      operation: 'DELETE',
      reason: 'Удаление расписания',
      beforeJson,
      afterJson: null
    })
    await tx.commit()
    return { success: true, message: 'Расписание удалено' }
    } catch (error) {
      await tx.rollback()
      throw error
    }
  } catch (error) {
    console.error('deleteTimetable DB error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Ошибка удаления' }
  }
}
