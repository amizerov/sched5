'use server'

import { getDbPool } from '@/lib/db'
import { readFile } from 'fs/promises'
import sql from 'mssql'
import path from 'path'
import { fetchPlanDisciplineRows } from '@/lib/fetch-plan-disciplines'

export type SemesterOption = 1 | 2

export interface StudyPlanRow {
  planId: number
  planName: string
  educLevelId: number | null
  educLevelName: string | null
  educLevelShortName: string | null
  typeId: number | null
  typeName: string | null
  typeShortName: string | null
  formId: number | null
  formName: string | null
  formShortName: string | null
  formNameEn: string | null
  formNameGenitive: string | null
  planNameEn: string | null
  standartGeneration: number | null
  standartName: string | null
  creationYear: number | null
  lastUsageYear: number | null
  unitTimeId: number | null
  unitTimeName: string | null
  unitTimeMinutes: number | null
  activeStudentsCnt: number
}

export interface SubPlanRow {
  subPlanId: number
  subPlanNumber: string | null
  subPlanName: string
  specialtyCount: number
  specialtyId: number | null
  specialtyMincod: string | null
  specialtyOkso: string | null
  specialtyTypeId: number | null
  specialtyTypeName: string | null
  specialtyName: string | null
  activeGroups: number
  activeStudents: number
  individualStudents: number
  subjectCount?: number
  canSchedule?: boolean
  reason?: string | null
}

export interface PlanDisciplineRow {
  blockName: string | null
  disciplineName: string
  activityType: string
  hoursPerWeek: number
  subplanSpecialization: string | null
  subPlanNumber: number | null
  studentCount: number
  groupCount: number
  componentId: number
  subjectOrderId: number
  subPlanId: number
  numTerm: number
  weeksCount: number | null
  audienceHours: number | null
}

export interface FetchPlansParams {
  nFirm: number
  yearStart: number
  numTerm: number
  fkFormEduc?: number | null
  fkType?: number | null
  educLevelId?: number | null
}

export interface EducPlanDictionaryOption {
  value: string
  label: string
}

export interface EducPlanDictionaries {
  educLevels: EducPlanDictionaryOption[]
  educForms: EducPlanDictionaryOption[]
}

let fetchActiveEducPlansSqlPromise: Promise<string> | null = null
let fetchActiveSubplansSqlPromise: Promise<string> | null = null

function logDevTiming(action: string, stage: string, startedAt: number): void {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[${action}] ${stage}: ${(performance.now() - startedAt).toFixed(1)} ms`)
  }
}

async function getFetchActiveEducPlansSql(): Promise<string> {
  if (!fetchActiveEducPlansSqlPromise) {
    fetchActiveEducPlansSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'fetch_active_educ_plans.sql'),
      'utf8'
    )
  }

  return fetchActiveEducPlansSqlPromise
}

async function getFetchActiveSubplansSql(): Promise<string> {
  if (!fetchActiveSubplansSqlPromise) {
    fetchActiveSubplansSqlPromise = readFile(
      path.join(process.cwd(), 'sql', 'fetch_active_subplans.sql'),
      'utf8'
    )
  }

  return fetchActiveSubplansSqlPromise
}

export async function fetchActivePlans(params: FetchPlansParams): Promise<StudyPlanRow[]> {
  const { nFirm, yearStart, numTerm } = params
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(yearStart) || yearStart < 1950) return []
  if (!Number.isFinite(numTerm) || numTerm < 1) return []
  const startedAt = performance.now()

  console.log('[fetchActivePlans] Running fetch_active_educ_plans.sql with params:', {
    Nfirm: nFirm,
    Year_Study: yearStart,
    Num_Term: numTerm,
    Fk_Form_Educ: params.fkFormEduc,
    Educ_Level: params.educLevelId
  })

  try {
    const poolStartedAt = performance.now()
    const pool = await getDbPool()
    logDevTiming('fetchActivePlans', 'DB connection', poolStartedAt)
    const req = pool.request()
      .input('Nfirm', sql.Int, nFirm)
      .input('Year_Study', sql.Int, yearStart)
      .input('Num_Term', sql.Int, numTerm)

    // Запрос использует 0 для фильтра "любой", а не NULL.
    req.input('Fk_Form_Educ', sql.Int, params.fkFormEduc ?? 0)
    req.input('Educ_Level', sql.Int, params.educLevelId ?? params.fkType ?? 0)

    const sqlFileStartedAt = performance.now()
    const querySql = await getFetchActiveEducPlansSql()
    logDevTiming('fetchActivePlans', 'read SQL file', sqlFileStartedAt)
    const queryStartedAt = performance.now()
    const result = await req.query(querySql)
    logDevTiming('fetchActivePlans', 'SQL query', queryStartedAt)

    console.log('[fetchActivePlans] Received recordset count:', result.recordset?.length || 0)
    if (result.recordset?.length > 0) {
      console.log('[fetchActivePlans] First row sample:', result.recordset[0])
    }

    return (result.recordset || []).map((row: any) => {
      const educLevelId = row.Educ_Level_ID == null ? null : Number(row.Educ_Level_ID)
      const educLevelName = row.Sched_Educ_Level_Name == null ? null : String(row.Sched_Educ_Level_Name).trim()
      const educLevelShortName = row.Sched_Educ_Level_Short_Name == null ? null : String(row.Sched_Educ_Level_Short_Name).trim()

      return {
        planId: Number(row.Plan_ID),
        planName: String(row.Plan_Name ?? ''),
        educLevelId,
        educLevelName,
        educLevelShortName,
        // Backward-compatible aliases for existing consumers.
        typeId: educLevelId,
        typeName: educLevelName,
        typeShortName: educLevelShortName,
        formId: row.Fk_Form_Educ == null ? null : Number(row.Fk_Form_Educ),
        formName: row.Sched_Form_Name == null ? null : String(row.Sched_Form_Name).trim(),
        formShortName: row.Sched_Form_Short_Name == null ? null : String(row.Sched_Form_Short_Name).trim(),
        formNameEn: row.Form_Name_En == null ? null : String(row.Form_Name_En),
        formNameGenitive: row.Form_Name_Genitive == null ? null : String(row.Form_Name_Genitive),
        planNameEn: row.Engl_Plan == null ? null : String(row.Engl_Plan).trim(),
        standartGeneration: row.Standart_Generation == null ? null : Number(row.Standart_Generation),
        standartName: row.Standart_Name == null ? null : String(row.Standart_Name),
        creationYear: row.God == null ? null : Number(row.God),
        lastUsageYear: row.Last_Usage_Year == null ? null : Number(row.Last_Usage_Year),
        unitTimeId: row.FK_Unit_Time == null ? null : Number(row.FK_Unit_Time),
        unitTimeName: row.Unit_Time_Name == null ? null : String(row.Unit_Time_Name).trim(),
        unitTimeMinutes: row.Unit_Time_Minutes == null ? null : Number(row.Unit_Time_Minutes),
        activeStudentsCnt: row.ActiveStudentsCnt == null ? 0 : Number(row.ActiveStudentsCnt)
      }
    })
  } catch (error) {
    console.error('fetchActivePlans error', error)
    return []
  } finally {
    logDevTiming('fetchActivePlans', 'total', startedAt)
  }
}

export async function fetchEducPlanDictionaries(): Promise<EducPlanDictionaries> {
  try {
    const pool = await getDbPool()
    const result = await pool.request().query(`
      SELECT id, [name]
      FROM msu_sched.dbo.Educ_Level
      ORDER BY id;

      SELECT id, [name]
      FROM msu_sched.dbo.Educ_Form
      ORDER BY id;
    `)

    const recordsets = result.recordsets as sql.IRecordSet<any>[]

    return {
      educLevels: (recordsets[0] || []).map((row: any) => ({
        value: String(row.id),
        label: String(row.name ?? '').trim()
      })),
      educForms: (recordsets[1] || []).map((row: any) => ({
        value: String(row.id),
        label: String(row.name ?? '').trim()
      }))
    }
  } catch (error) {
    console.error('fetchEducPlanDictionaries error', error)
    return {
      educLevels: [],
      educForms: []
    }
  }
}

export async function fetchSubplans(nFirm: number, planId: number, yearStart: number, course: number): Promise<SubPlanRow[]> {
  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(planId) || planId <= 0) return []
  if (!Number.isFinite(yearStart) || !Number.isFinite(course)) return []
  const startedAt = performance.now()

  // Calculate YearEnter = YearStart - Course + 1
  const yearEnter = yearStart - course + 1

  try {
    const poolStartedAt = performance.now()
    const pool = await getDbPool()
    logDevTiming('fetchSubplans', 'DB connection', poolStartedAt)
    const request = pool.request()
      .input('NFirm', sql.Int, nFirm)
      .input('PrK_Plan', sql.Int, planId)
      .input('YearEnter', sql.Int, yearEnter)
    const sqlFileStartedAt = performance.now()
    const querySql = await getFetchActiveSubplansSql()
    logDevTiming('fetchSubplans', 'read SQL file', sqlFileStartedAt)
    const queryStartedAt = performance.now()
    const result = await request.query(querySql)
    logDevTiming('fetchSubplans', 'SQL query', queryStartedAt)

    return (result.recordset || []).map((row: any) => ({
      subPlanId: Number(row.Sub_Plan_ID),
      subPlanNumber: row.Sub_Plan_Num == null ? null : String(row.Sub_Plan_Num),
      subPlanName: row.Sub_Plan_Name == null ? 'Без названия' : String(row.Sub_Plan_Name),
      specialtyCount: row.Specialty_Count == null ? 0 : Number(row.Specialty_Count),
      specialtyId: row.Specialty_ID == null ? null : Number(row.Specialty_ID),
      specialtyMincod: row.Specialty_Mincod == null ? null : String(row.Specialty_Mincod).trim(),
      specialtyOkso: row.Specialty_OKSO == null ? null : String(row.Specialty_OKSO).trim(),
      specialtyTypeId: row.Specialty_Type_ID == null ? null : Number(row.Specialty_Type_ID),
      specialtyTypeName: row.Specialty_Type_Name == null ? null : String(row.Specialty_Type_Name).trim(),
      specialtyName: row.Specialty_Name == null ? null : String(row.Specialty_Name).trim(),
      activeGroups: row.Active_Groups == null ? 0 : Number(row.Active_Groups),
      activeStudents: row.Active_Students == null ? 0 : Number(row.Active_Students),
      individualStudents: row.Individual_Students == null ? 0 : Number(row.Individual_Students)
    }))
  } catch (error) {
    console.error('fetchSubplans error', error)
    return []
  } finally {
    logDevTiming('fetchSubplans', 'total', startedAt)
  }
}

export async function fetchSchedulableSubplans(params: {
  nFirm: number
  planId: number
  academicYearStart: number
  course: number
  semesterInCourse: SemesterOption
  planActiveStudents?: number | null
}): Promise<SubPlanRow[]> {
  const nFirm = Number(params.nFirm)
  const planId = Number(params.planId)
  const academicYearStart = Number(params.academicYearStart)
  const course = Number(params.course)
  const semesterInCourse = Number(params.semesterInCourse)

  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(planId) || planId <= 0) return []
  if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) return []
  if (!Number.isFinite(course) || course < 1) return []
  if (semesterInCourse !== 1 && semesterInCourse !== 2) return []

  const allSubplans = await fetchSubplans(nFirm, planId, academicYearStart, course)
  if (!allSubplans.length) return []

  try {
    const disciplineRows = await fetchPlanDisciplineRows({
      nFirm,
      planId,
      subPlanId: null,
      academicYear: academicYearStart,
      course,
      semesterInCourse
    })
    const subjectOrdersBySubplanId = new Map<number, Set<number>>()
    for (const row of disciplineRows) {
      const subPlanId = Number(row.Sub_Plan_ID ?? row.PrK_Sub_Plan)
      const subjectOrderId = Number(row.Subject_Order_ID ?? row.PrK_Subject_Order)
      if (!Number.isFinite(subPlanId) || subPlanId <= 0 || !Number.isFinite(subjectOrderId) || subjectOrderId <= 0) continue
      const subjectOrders = subjectOrdersBySubplanId.get(subPlanId) ?? new Set<number>()
      subjectOrders.add(subjectOrderId)
      subjectOrdersBySubplanId.set(subPlanId, subjectOrders)
    }

    const planActiveStudents = Number(params.planActiveStudents)

    return allSubplans
      .map((subplan) => {
        const isMainSubplan = String(subplan.subPlanNumber ?? '').trim() === '0'
        const activeStudents = isMainSubplan && Number.isFinite(planActiveStudents)
          ? Math.max(0, planActiveStudents)
          : subplan.activeStudents

        const subjectCount = subjectOrdersBySubplanId.get(subplan.subPlanId)?.size ?? 0
        // Контингент нового набора может быть ещё не распределён по подпланам.
        // Это не делает сам подплан и его плановые нагрузки недоступными.
        const canSchedule = subjectCount > 0
        const reason = subjectCount <= 0
          ? 'Нет актуальных предметов для выбранного курса и семестра'
          : null

        return { ...subplan, activeStudents, subjectCount, canSchedule, reason }
      })
  } catch (error) {
    console.error('fetchSchedulableSubplans error', error)
    return []
  }
}

export async function fetchPlanDisciplines(params: {
  nFirm: number
  planId: number
  academicYear: number
  course: number
  semesterInCourse: SemesterOption
  subPlanId?: number | null
}): Promise<PlanDisciplineRow[]> {
  const { nFirm, planId, academicYear, course, semesterInCourse } = params
  const explicitSubPlanId = params.subPlanId == null ? null : Number(params.subPlanId)

  if (!Number.isFinite(nFirm) || nFirm <= 0) return []
  if (!Number.isFinite(planId) || planId <= 0) return []
  if (!Number.isFinite(academicYear) || academicYear < 1950) return []
  if (!Number.isFinite(course) || course < 1) return []
  if (semesterInCourse !== 1 && semesterInCourse !== 2) return []
  if (explicitSubPlanId !== null && (!Number.isInteger(explicitSubPlanId) || explicitSubPlanId <= 0)) return []

  try {
    const rows = await fetchPlanDisciplineRows({
      nFirm,
      planId,
      academicYear,
      course,
      semesterInCourse,
      // NULL means the whole education plan. A subplan is filtered only when
      // the caller passes an explicit user selection.
      subPlanId: explicitSubPlanId
    })

    return rows.map((row: any) => ({
      blockName: row.Block_Name == null ? null : String(row.Block_Name).trim(),
      disciplineName: row.Discipline_Name == null ? '' : String(row.Discipline_Name).trim(),
      activityType: row.Activity_Type == null ? '' : String(row.Activity_Type).trim(),
      hoursPerWeek: row.Hours_Per_Week == null ? 0 : Number(row.Hours_Per_Week),
      subplanSpecialization: row.Subplan_Specialization == null ? null : String(row.Subplan_Specialization).trim(),
      subPlanNumber: row.Sub_Plan_Num == null ? null : Number(row.Sub_Plan_Num),
      studentCount: row.Student_Count == null ? 0 : Number(row.Student_Count),
      groupCount: row.Group_Count == null ? 0 : Number(row.Group_Count),
      componentId: row.Component_ID == null ? 0 : Number(row.Component_ID),
      subjectOrderId: row.Subject_Order_ID == null ? 0 : Number(row.Subject_Order_ID),
      subPlanId: row.Sub_Plan_ID == null ? 0 : Number(row.Sub_Plan_ID),
      numTerm: row.Num_Term == null ? 0 : Number(row.Num_Term),
      weeksCount: row.Weeks_Count == null ? null : Number(row.Weeks_Count),
      audienceHours: row.Audience_Hours == null ? null : Number(row.Audience_Hours)
    }))
  } catch (error) {
    console.error('fetchPlanDisciplines error', error)
    return []
  }
}
