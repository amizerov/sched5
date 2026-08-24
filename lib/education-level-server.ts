import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getDbPool, sql } from '@/lib/db'
import {
  resolveDraftLevelFromPlanResolution,
  resolveEducationLevelFromEvidence,
  resolveSeriesLevelFromPlanResolutions,
  type CanonicalEducationLevelId,
  type DraftEducationLevelResolution,
  type EducationLevelResolution,
  type SeriesEducationLevelResolution
} from '@/lib/education-level-resolution'
import {
  resolveDraftTimeScopeFromEvidence,
  resolveEducationFormFromPlans,
  resolveSeriesTimeScopeFromEvidence,
  selectSeriesEducationalPlanSet,
  type DraftTimeScopeResolution,
  type EducationFormResolution,
  type SeriesEducationalPlanSource,
  type SeriesTimeScopeResolution
} from '@/lib/series-time-scope'

let educPlanSql: string | null = null
let seriesSql: string | null = null

async function getEducPlanSql(): Promise<string> {
  educPlanSql ??= await readFile(path.join(process.cwd(), 'sql', 'resolve_education_level_for_educ_plan.sql'), 'utf8')
  return educPlanSql
}

async function getSeriesSql(): Promise<string> {
  seriesSql ??= await readFile(path.join(process.cwd(), 'sql', 'resolve_education_level_for_series.sql'), 'utf8')
  return seriesSql
}

function positiveInt(value: unknown): number | null {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

function parseAcademicYearStart(value: unknown): number | null {
  const match = String(value ?? '').match(/\b(19|20)\d{2}\b/)
  return match ? positiveInt(match[0]) : null
}

async function loadEducationLevelNames(): Promise<Partial<Record<CanonicalEducationLevelId, string>>> {
  const pool = await getDbPool()
  const result = await pool.request().query(`
    SELECT id, [name]
    FROM msu_sched.dbo.Educ_Level
    WHERE id IN (1, 2, 3)
  `)
  const names: Partial<Record<CanonicalEducationLevelId, string>> = {}
  for (const row of result.recordset ?? []) {
    const id = Number(row.id)
    if (id !== 1 && id !== 2 && id !== 3) continue
    const name = String(row.name ?? '').trim()
    if (name) names[id] = name
  }
  return names
}

type EducPlanFacts = {
  level: EducationLevelResolution
  form: { planFound: boolean; educationFormId: number | null }
}

async function resolveEducPlanFacts(educPlanId: number): Promise<EducPlanFacts> {
  const normalizedEducPlanId = positiveInt(educPlanId)
  if (!normalizedEducPlanId) {
    return {
      level: { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_not_found' },
      form: { planFound: false, educationFormId: null }
    }
  }

  const pool = await getDbPool()
  const [evidenceResult, names] = await Promise.all([
    pool.request().input('educ_plan_id', sql.Int, normalizedEducPlanId).query(await getEducPlanSql()),
    loadEducationLevelNames()
  ])
  const rows = evidenceResult.recordset ?? []
  const planFound = rows.length > 0
  return {
    level: resolveEducationLevelFromEvidence({
      planFound,
      mainSubPlanFound: rows.some((row: any) => positiveInt(row.main_subplan_id) != null),
      combinations: rows
        .filter((row: any) => positiveInt(row.main_subplan_id) != null)
        .map((row: any) => ({
          planTypeId: positiveInt(row.plan_type_id),
          specTypeId: positiveInt(row.spec_type_id)
        }))
    }, names),
    form: {
      planFound,
      educationFormId: rows.some((row: any) => positiveInt(row.resolved_form_id) != null)
        ? positiveInt(rows[0]?.resolved_form_id)
        : null
    }
  }
}

export async function resolveEducationLevelForEducPlan(educPlanId: number): Promise<EducationLevelResolution> {
  return (await resolveEducPlanFacts(educPlanId)).level
}

export async function resolveEducationFormForEducPlan(educPlanId: number): Promise<EducationFormResolution> {
  return resolveEducationFormFromPlans([(await resolveEducPlanFacts(educPlanId)).form])
}

export type SeriesEducationalPlansResolution = {
  seriesFound: boolean
  source: SeriesEducationalPlanSource | null
  planIds: number[]
  timetableId: number | null
  timetableExists: boolean
  operationalCourseNo: number | null
  academicYearStart: number | null
  planLoadYearEnters: number[]
}

export async function resolveSeriesEducationalPlans(seriesId: number): Promise<SeriesEducationalPlansResolution> {
  const empty: SeriesEducationalPlansResolution = {
    seriesFound: false, source: null, planIds: [], timetableId: null, timetableExists: false,
    operationalCourseNo: null, academicYearStart: null, planLoadYearEnters: []
  }
  const normalizedSeriesId = positiveInt(seriesId)
  if (!normalizedSeriesId) return empty

  const pool = await getDbPool()
  const result = await pool.request().input('series_id', sql.Int, normalizedSeriesId).query(await getSeriesSql())
  const rows = result.recordset ?? []
  if (rows.length === 0) return empty

  const planLoadIds = Array.from(new Set(rows
    .map((row: any) => positiveInt(row.plan_load_educ_plan_id))
    .filter((id: number | null): id is number => id != null))).sort((a, b) => a - b)
  const fallbackPlanId = positiveInt(rows[0]?.fallback_educ_plan_id)
  const selectedPlans = selectSeriesEducationalPlanSet(planLoadIds, fallbackPlanId)

  return {
    seriesFound: true,
    source: selectedPlans.source,
    planIds: selectedPlans.planIds,
    timetableId: positiveInt(rows[0]?.timetable_id),
    timetableExists: Number(rows[0]?.timetable_exists) === 1,
    operationalCourseNo: positiveInt(rows[0]?.series_course_no),
    academicYearStart: positiveInt(rows[0]?.educ_year_start) ?? parseAcademicYearStart(rows[0]?.academic_year),
    planLoadYearEnters: selectedPlans.source === 'plan_load'
      ? Array.from(new Set(rows
          .map((row: any) => positiveInt(row.plan_load_year_enter))
          .filter((year: number | null): year is number => year != null))).sort((a, b) => a - b)
      : []
  }
}

export async function resolveSeriesEducationLevel(seriesId: number): Promise<SeriesEducationLevelResolution> {
  const planSet = await resolveSeriesEducationalPlans(seriesId)
  const resolutions = await Promise.all(planSet.planIds.map(async (planId) => (await resolveEducPlanFacts(planId)).level))
  return resolveSeriesLevelFromPlanResolutions({
    seriesFound: planSet.seriesFound,
    planLoadResolutions: planSet.source === 'plan_load' ? resolutions : [],
    fallbackResolution: planSet.source === 'series_plan' ? resolutions[0] ?? null : null
  })
}

export async function resolveSeriesTimeScope(seriesId: number): Promise<SeriesTimeScopeResolution> {
  const planSet = await resolveSeriesEducationalPlans(seriesId)
  const planFacts = await Promise.all(planSet.planIds.map(resolveEducPlanFacts))
  const educationLevel = resolveSeriesLevelFromPlanResolutions({
    seriesFound: planSet.seriesFound,
    planLoadResolutions: planSet.source === 'plan_load' ? planFacts.map((facts) => facts.level) : [],
    fallbackResolution: planSet.source === 'series_plan' ? planFacts[0]?.level ?? null : null
  })
  const educationForm = resolveEducationFormFromPlans(planFacts.map((facts) => facts.form))
  const derivedCourseNos = planSet.academicYearStart == null ? [] : planSet.planLoadYearEnters
    .map((yearEnter) => planSet.academicYearStart! - yearEnter + 1)
    .filter((course) => Number.isInteger(course) && course > 0)

  return resolveSeriesTimeScopeFromEvidence({
    seriesFound: planSet.seriesFound,
    timetableId: planSet.timetableId,
    timetableExists: planSet.timetableExists,
    educationalPlanSource: planSet.source,
    educationLevel,
    educationForm,
    operationalCourseNo: planSet.operationalCourseNo,
    derivedCourseNos
  })
}

export async function resolveDraftEducationLevel(args: {
  educPlanId: number
  educationLevelId: number | null
}): Promise<DraftEducationLevelResolution> {
  const planResolution = await resolveEducationLevelForEducPlan(args.educPlanId)
  return resolveDraftLevelFromPlanResolution(planResolution, positiveInt(args.educationLevelId))
}

export async function resolveDraftTimeScope(args: {
  timetableId: number
  courseNo: number
  educationLevelId: number
  educationFormId: number
  educPlanId: number
}): Promise<DraftTimeScopeResolution> {
  const timetableId = positiveInt(args.timetableId)
  const pool = await getDbPool()
  const [timetableResult, planFacts] = await Promise.all([
    timetableId
      ? pool.request().input('timetable_id', sql.Int, timetableId)
          .query('SELECT CASE WHEN EXISTS (SELECT 1 FROM msu_sched.dbo.Timetable WHERE id = @timetable_id) THEN 1 ELSE 0 END AS timetable_exists')
      : Promise.resolve({ recordset: [] }),
    resolveEducPlanFacts(args.educPlanId)
  ])
  return resolveDraftTimeScopeFromEvidence({
    timetableId,
    timetableExists: Number(timetableResult.recordset?.[0]?.timetable_exists) === 1,
    courseNo: positiveInt(args.courseNo),
    educationLevelId: positiveInt(args.educationLevelId),
    educationFormId: positiveInt(args.educationFormId),
    canonicalEducationLevel: planFacts.level,
    canonicalEducationForm: resolveEducationFormFromPlans([planFacts.form])
  })
}
