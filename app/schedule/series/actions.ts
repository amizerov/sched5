'use server'

import { fetchActivePlans, fetchSubplans } from '@/app/educplans/actions'
import { getDbPool } from '@/lib/db'
import { getSeriesMetadataColumns } from '@/lib/seriesMetadata'
import sql from 'mssql'

const MSU_SCHED = 'msu_sched.dbo'

export interface TimetableListItem {
  id: number
  name: string
  facultetId: number
  educPlanId: number | null
  educPlanName: string | null
  academicYear: string
  periodType: string
  periodName: string
  status: string
  startDate: string | null
  endDate: string | null
}

export interface SeriesListItem {
  id: string
  name: string
  teacherName: string | null
  subPlanId: number | null
  classTypeId: number | null
  hoursLoad: number | null
  actualPlannedHours: number | null
  createdAt: string | null
  lessonsCount: number
  courseNumber: number | null
  typeBusinessId: number | null
  academicYearStart: number | null

  timetableId: number | null
  facultetId: number | null
  academicYear: string | null
  periodName: string | null
}

export interface EducPlanSummary {
  id: number
  name: string
}

export interface SelectedSubPlanSummary {
  studentCount: number | null
  isZeroSubPlan: boolean
  subPlanNumber: string | null
}

function toIsoDateTime(value: any): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function toIsoDate(value: any): string | null {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(0, 10)
}

function computeNumTerm(kurs: number, semestr: number): number | null {
  const normalizedKurs = Number(kurs)
  const normalizedSemestr = Number(semestr)

  if (!Number.isFinite(normalizedKurs) || normalizedKurs < 1) return null
  if (!Number.isFinite(normalizedSemestr) || (normalizedSemestr !== 1 && normalizedSemestr !== 2)) return null

  return (normalizedKurs - 1) * 2 + normalizedSemestr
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

export async function getTimetablesByFaculty(nFirm: number): Promise<TimetableListItem[]> {
  try {
    if (!Number.isFinite(nFirm) || nFirm <= 0) return []

    // Timetable.facultet_id ссылается на msu_sched.dbo.Facultet.id,
    // а в UI хранится NFirm из основной БД.
    const msuFacultetId = await resolveMsuFacultetIdByNFirm(nFirm)
    if (!msuFacultetId) return []

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('facultet_id', sql.Int, msuFacultetId)
      .query(
        `
        SELECT
          t.id,
          t.name,
          t.educplan_id,
          t.facultet_id,
          t.academic_year,
          t.period_type,
          t.period_name,
          t.status,
          t.start_date,
          t.end_date
        FROM ${MSU_SCHED}.Timetable t
        WHERE t.facultet_id = @facultet_id
        ORDER BY t.academic_year DESC, t.id DESC
        `
      )

    const list = (res.recordset || []).map((r: any) => ({
      id: Number(r.id),
      name: String(r.name ?? ''),
      facultetId: Number(r.facultet_id),
      educPlanId: r.educplan_id == null ? null : Number(r.educplan_id),
      academicYear: String(r.academic_year ?? ''),
      periodType: String(r.period_type ?? ''),
      periodName: String(r.period_name ?? ''),
      status: String(r.status ?? ''),
      startDate: toIsoDate(r.start_date),
      endDate: toIsoDate(r.end_date)
    }))

    const planIds = Array.from(
      new Set(
        list
          .map((item) => item.educPlanId)
          .filter((id): id is number => id != null && Number.isFinite(id) && id > 0)
      )
    )

    let planNameMap: Map<number, string> | null = null

    if (planIds.length) {
      try {
        const planRequest = pool.request()
        const placeholders = planIds
          .map((planId, index) => {
            const paramName = `plan${index}`
            planRequest.input(paramName, sql.Int, planId)
            return `@${paramName}`
          })
          .join(', ')

        const planRes = await planRequest.query(
          `
          SELECT PrK_Plan AS id, Name_Plan AS name
          FROM dbo.Educ_Plan
          WHERE PrK_Plan IN (${placeholders})
          `
        )

        planNameMap = new Map<number, string>()
        for (const row of planRes.recordset || []) {
          const id = Number(row.id)
          const name = typeof row.name === 'string' ? row.name.trim() : ''
          if (Number.isFinite(id) && name) {
            planNameMap.set(id, name)
          }
        }
      } catch (planError) {
        console.error('Failed to load study plan names', planError)
      }
    }

    return list.map((item) => ({
      ...item,
      educPlanName:
        item.educPlanId != null && planNameMap ? planNameMap.get(item.educPlanId) ?? null : null
    }))
  } catch (error) {
    console.error('getTimetablesByFaculty DB error:', error)
    return []
  }
}

export async function getSeriesList(params?: {
  timetableId?: number
  educPlanId?: number | null
  subPlanId?: number | null
  kurs?: number | null
  typeBusinessId?: number | null
  academicYearStart?: number | null
}): Promise<SeriesListItem[]> {
  try {
    const pool = await getDbPool()
    const metadataColumns = await getSeriesMetadataColumns()

    const timetableId = params?.timetableId
    const filterByTimetable = Number.isFinite(timetableId) && (timetableId as number) > 0

    const educPlanId = params?.educPlanId
    const filterByEducPlan =
      Number.isFinite(educPlanId) && (educPlanId as number) > 0

    const subPlanId = params?.subPlanId
    const filterBySubPlan = metadataColumns.subPlanId && Number.isFinite(subPlanId) && (subPlanId as number) > 0

    const kurs = params?.kurs
    const filterByKurs = metadataColumns.kurs && Number.isFinite(kurs) && (kurs as number) > 0

    const typeBusinessId = params?.typeBusinessId
    const filterByTypeBusiness =
      metadataColumns.typeBusinessId && Number.isFinite(typeBusinessId) && (typeBusinessId as number) > 0

    const academicYearStart = params?.academicYearStart
    const filterByAcademicYearStart =
      metadataColumns.educYearStart &&
      Number.isFinite(academicYearStart) &&
      (academicYearStart as number) > 1900

    const req = pool.request()
    if (filterByTimetable) {
      req.input('timetable_id', sql.Int, timetableId as number)
    }

    if (filterByEducPlan) {
      req.input('educplan_id', sql.Int, educPlanId as number)
    }

    if (filterBySubPlan) {
      req.input('subplan_id', sql.Int, subPlanId as number)
    }

    if (filterByKurs) {
      req.input('kurs', sql.Int, kurs as number)
    }

    if (filterByTypeBusiness) {
      req.input('type_business_id', sql.Int, typeBusinessId as number)
    }

    if (filterByAcademicYearStart) {
      req.input('educ_year_start', sql.Int, academicYearStart as number)
    }

    const whereClauses = [
      filterByTimetable ? 's.timetable_id = @timetable_id' : null,
      filterByEducPlan ? 's.educplan_id = @educplan_id' : null,
      filterBySubPlan ? '(s.subplan_id = @subplan_id OR s.subplan_id IS NULL)' : null,
      filterByKurs ? 's.kurs = @kurs' : null,
      filterByTypeBusiness ? 's.type_business_id = @type_business_id' : null,
      filterByAcademicYearStart ? 's.educ_year_start = @educ_year_start' : null
    ].filter(Boolean)

    const optionalSelects = [
      metadataColumns.subPlanId ? 's.subplan_id AS subPlanId' : 'CAST(NULL AS INT) AS subPlanId',
      metadataColumns.kurs ? 's.kurs AS kursNumber' : 'CAST(NULL AS INT) AS kursNumber',
      metadataColumns.typeBusinessId
        ? 's.type_business_id AS typeBusinessId'
        : 'CAST(NULL AS INT) AS typeBusinessId',
      metadataColumns.educYearStart
        ? 's.educ_year_start AS academicYearStart'
        : 'CAST(NULL AS INT) AS academicYearStart'
    ]

    const optionalGroupBy = [
      metadataColumns.subPlanId ? 's.subplan_id' : null,
      metadataColumns.kurs ? 's.kurs' : null,
      metadataColumns.typeBusinessId ? 's.type_business_id' : null,
      metadataColumns.educYearStart ? 's.educ_year_start' : null
    ].filter(Boolean)

    const res = await req.query(
      `
      SELECT
        s.id            AS id,
        s.Name          AS name,
        p.Name          AS teacherName,
        s.classType_id  AS classTypeId,
        s.hoursLoad     AS hoursLoad,
        CAST(COALESCE(SUM(CASE
          WHEN sc.startDt IS NOT NULL AND sc.endDt IS NOT NULL
            THEN DATEDIFF(MINUTE, sc.startDt, sc.endDt) / 45.0
          ELSE 0
        END), 0) AS DECIMAL(10,1)) AS actualPlannedHours,
        s.created_at    AS createdAt,
        s.timetable_id  AS timetableId,
        t.facultet_id   AS facultetId,
        t.academic_year AS academicYear,
        t.period_name   AS periodName,
        ${optionalSelects.join(',\n        ')},
        COUNT(sc.id)    AS lessonsCount
      FROM ${MSU_SCHED}.Series s
      LEFT JOIN ${MSU_SCHED}.Timetable t ON t.id = s.timetable_id
      LEFT JOIN ${MSU_SCHED}.Prepod p ON p.id = s.prepod_id
      LEFT JOIN ${MSU_SCHED}.Schedule sc ON sc.series_id = s.id
      ${whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : ''}
      GROUP BY
        s.id,
        s.Name,
        p.Name,
        s.classType_id,
        s.hoursLoad,
        s.created_at,
        s.timetable_id,
        t.facultet_id,
        t.academic_year,
        t.period_name${optionalGroupBy.length ? `,\n        ${optionalGroupBy.join(',\n        ')}` : ''}
      ORDER BY s.id DESC
      `
    )

    return (res.recordset || []).map((r: any) => ({
      id: String(r.id),
      name: String(r.name ?? ''),
      teacherName: r.teacherName == null ? null : String(r.teacherName),
      subPlanId: r.subPlanId == null ? null : Number(r.subPlanId),
      classTypeId: r.classTypeId == null ? null : Number(r.classTypeId),
      hoursLoad: r.hoursLoad == null ? null : Number(r.hoursLoad),
      actualPlannedHours: r.actualPlannedHours == null ? null : Number(r.actualPlannedHours),
      createdAt: toIsoDateTime(r.createdAt),
      lessonsCount: Number(r.lessonsCount ?? 0),
      courseNumber: r.kursNumber == null ? null : Number(r.kursNumber),
      typeBusinessId: r.typeBusinessId == null ? null : Number(r.typeBusinessId),
      academicYearStart: r.academicYearStart == null ? null : Number(r.academicYearStart),
      timetableId: r.timetableId == null ? null : Number(r.timetableId),
      facultetId: r.facultetId == null ? null : Number(r.facultetId),
      academicYear: r.academicYear == null ? null : String(r.academicYear),
      periodName: r.periodName == null ? null : String(r.periodName)
    }))
  } catch (error) {
    console.error('getSeriesList DB error:', error)
    return []
  }
}

export async function getEducPlanSummary(educPlanId: number): Promise<EducPlanSummary | null> {
  try {
    if (!Number.isFinite(educPlanId) || educPlanId <= 0) return null

    const pool = await getDbPool()
    const res = await pool
      .request()
      .input('id', sql.Int, educPlanId)
      .query(
        `
        SELECT TOP 1 PrK_Plan AS id, Name_Plan AS name
        FROM dbo.Educ_Plan
        WHERE PrK_Plan = @id
        `
      )

    const row = res.recordset?.[0]
    if (!row) return null

    const id = Number(row.id)
    const name = typeof row.name === 'string' ? row.name.trim() : ''
    if (!Number.isFinite(id) || id <= 0 || !name) return null
    return { id, name }
  } catch (error) {
    console.error('getEducPlanSummary DB error:', error)
    return null
  }
}

export async function getSelectedSubPlanSummary(params: {
  facultyId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  academicYearStart?: number | null
  kurs?: number | null
  semestr?: number | null
  formEducId?: number | null
  typeBusinessId?: number | null
}): Promise<SelectedSubPlanSummary | null> {
  try {
    const facultyId = Number(params.facultyId)
    const educPlanId = Number(params.educPlanId)
    const subPlanId = Number(params.subPlanId)
    const academicYearStart = Number(params.academicYearStart)
    const kurs = Number(params.kurs)
    const semestr = Number(params.semestr)

    if (!Number.isFinite(facultyId) || facultyId <= 0) return null
    if (!Number.isFinite(educPlanId) || educPlanId <= 0) return null
    if (!Number.isFinite(subPlanId) || subPlanId <= 0) return null
    if (!Number.isFinite(academicYearStart) || academicYearStart < 1950) return null
    if (!Number.isFinite(kurs) || kurs <= 0) return null

    const numTerm = computeNumTerm(kurs, semestr)
    if (!numTerm) return null

    const [plans, subPlans] = await Promise.all([
      fetchActivePlans({
        nFirm: facultyId,
        yearStart: academicYearStart,
        numTerm,
        fkFormEduc: params.formEducId ?? 0,
        fkType: params.typeBusinessId ?? 0
      }),
      fetchSubplans(educPlanId, academicYearStart, kurs)
    ])

    const selectedSubPlan = subPlans.find((item) => item.subPlanId === subPlanId)
    if (!selectedSubPlan) {
      return null
    }

    const isZeroSubPlan = String(selectedSubPlan.subPlanNumber ?? '').trim() === '0'
    const selectedPlan = plans.find((item) => item.planId === educPlanId)
    const studentCount = isZeroSubPlan
      ? selectedPlan?.activeStudentsCnt ?? selectedSubPlan.activeStudents
      : selectedSubPlan.activeStudents

    return {
      studentCount: Number.isFinite(studentCount) ? Math.max(0, studentCount) : null,
      isZeroSubPlan,
      subPlanNumber: selectedSubPlan.subPlanNumber ?? null
    }
  } catch (error) {
    console.error('getSelectedSubPlanSummary error', error)
    return null
  }
}
