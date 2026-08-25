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

type SeriesEducationalPlanSource = 'plan_load' | 'series_plan'

function selectSeriesEducationalPlanSet(planLoadIds: number[], fallbackPlanId: number | null): {
  source: SeriesEducationalPlanSource | null
  planIds: number[]
} {
  if (planLoadIds.length > 0) return { source: 'plan_load', planIds: planLoadIds }
  return fallbackPlanId == null
    ? { source: null, planIds: [] }
    : { source: 'series_plan', planIds: [fallbackPlanId] }
}

async function resolveEducPlanLevel(educPlanId: number): Promise<EducationLevelResolution> {
  const normalizedEducPlanId = positiveInt(educPlanId)
  if (!normalizedEducPlanId) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_not_found' }
  }

  const pool = await getDbPool()
  const [evidenceResult, names] = await Promise.all([
    pool.request().input('educ_plan_id', sql.Int, normalizedEducPlanId).query(await getEducPlanSql()),
    loadEducationLevelNames()
  ])
  const rows = evidenceResult.recordset ?? []
  const planFound = rows.length > 0
  return resolveEducationLevelFromEvidence({
    planFound,
    mainSubPlanFound: rows.some((row: any) => positiveInt(row.main_subplan_id) != null),
    combinations: rows
      .filter((row: any) => positiveInt(row.main_subplan_id) != null)
      .map((row: any) => ({
        planTypeId: positiveInt(row.plan_type_id),
        specTypeId: positiveInt(row.spec_type_id)
      }))
  }, names)
}

export async function resolveEducationLevelForEducPlan(educPlanId: number): Promise<EducationLevelResolution> {
  return resolveEducPlanLevel(educPlanId)
}

export type SeriesEducationalPlansResolution = {
  seriesFound: boolean
  source: SeriesEducationalPlanSource | null
  planIds: number[]
}

export async function resolveSeriesEducationalPlans(seriesId: number): Promise<SeriesEducationalPlansResolution> {
  const empty: SeriesEducationalPlansResolution = {
    seriesFound: false, source: null, planIds: []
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
    planIds: selectedPlans.planIds
  }
}

export async function resolveSeriesEducationLevel(seriesId: number): Promise<SeriesEducationLevelResolution> {
  const planSet = await resolveSeriesEducationalPlans(seriesId)
  const resolutions = await Promise.all(planSet.planIds.map(resolveEducPlanLevel))
  return resolveSeriesLevelFromPlanResolutions({
    seriesFound: planSet.seriesFound,
    planLoadResolutions: planSet.source === 'plan_load' ? resolutions : [],
    fallbackResolution: planSet.source === 'series_plan' ? resolutions[0] ?? null : null
  })
}

export async function resolveDraftEducationLevel(args: {
  educPlanId: number
  educationLevelId: number | null
}): Promise<DraftEducationLevelResolution> {
  const planResolution = await resolveEducationLevelForEducPlan(args.educPlanId)
  return resolveDraftLevelFromPlanResolution(planResolution, positiveInt(args.educationLevelId))
}
