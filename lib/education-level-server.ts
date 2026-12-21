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

type EducationLevelExecutor = Awaited<ReturnType<typeof getDbPool>> | sql.Transaction
type EducationLevelNames = Partial<Record<CanonicalEducationLevelId, string>>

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

async function loadEducationLevelNames(executor: EducationLevelExecutor): Promise<EducationLevelNames> {
  const result = await executor.request().query(`
    SELECT id, [name]
    FROM msu_sched.dbo.Educ_Level
    WHERE id IN (1, 2, 3)
  `)
  const names: EducationLevelNames = {}
  for (const row of result.recordset ?? []) {
    const id = Number(row.id)
    if (id !== 1 && id !== 2 && id !== 3) continue
    const name = String(row.name ?? '').trim()
    if (name) names[id] = name
  }
  return names
}

type SeriesEducationalPlanSource = 'plan_load' | 'series_plan'

type EducationPlanKey = { id: number; nfirm: number | null }

function selectSeriesEducationalPlanSet(planLoads: EducationPlanKey[], fallbackPlan: EducationPlanKey | null): {
  source: SeriesEducationalPlanSource | null
  plans: EducationPlanKey[]
} {
  if (planLoads.length > 0) return { source: 'plan_load', plans: planLoads }
  return fallbackPlan == null
    ? { source: null, plans: [] }
    : { source: 'series_plan', plans: [fallbackPlan] }
}

async function resolveEducPlanLevel(
  educPlanId: number,
  facultyNfirm: number | null = null,
  executor?: EducationLevelExecutor,
  levelNames?: EducationLevelNames
): Promise<EducationLevelResolution> {
  const normalizedEducPlanId = positiveInt(educPlanId)
  if (!normalizedEducPlanId) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_not_found' }
  }

  const database = executor ?? await getDbPool()
  const evidenceResult = await database.request()
    .input('educ_plan_id', sql.Int, normalizedEducPlanId)
    .input('faculty_nfirm', sql.Int, facultyNfirm)
    .query(await getEducPlanSql())
  const names = levelNames ?? await loadEducationLevelNames(database)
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
  plans: EducationPlanKey[]
}

export async function resolveSeriesEducationalPlans(seriesId: number, executor?: EducationLevelExecutor): Promise<SeriesEducationalPlansResolution> {
  const empty: SeriesEducationalPlansResolution = {
    seriesFound: false, source: null, plans: []
  }
  const normalizedSeriesId = positiveInt(seriesId)
  if (!normalizedSeriesId) return empty

  const database = executor ?? await getDbPool()
  const result = await database.request().input('series_id', sql.Int, normalizedSeriesId).query(await getSeriesSql())
  const rows = result.recordset ?? []
  if (rows.length === 0) return empty

  const planLoads = new Map<string, EducationPlanKey>()
  for (const row of rows) {
    const id = positiveInt(row.plan_load_educ_plan_id)
    if (id == null) continue
    const nfirm = positiveInt(row.plan_load_nfirm)
    planLoads.set(`${nfirm}:${id}`, { id, nfirm })
  }
  const fallbackPlanId = positiveInt(rows[0]?.fallback_educ_plan_id)
  const fallbackPlan = fallbackPlanId == null ? null : { id: fallbackPlanId, nfirm: positiveInt(rows[0]?.fallback_nfirm) }
  const selectedPlans = selectSeriesEducationalPlanSet(Array.from(planLoads.values()), fallbackPlan)

  return {
    seriesFound: true,
    source: selectedPlans.source,
    plans: selectedPlans.plans
  }
}

export async function resolveSeriesEducationLevel(seriesId: number, executor?: EducationLevelExecutor): Promise<SeriesEducationLevelResolution> {
  const planSet = await resolveSeriesEducationalPlans(seriesId, executor)
  const resolutions: EducationLevelResolution[] = []
  let names: EducationLevelNames | undefined
  for (const { id, nfirm } of planSet.plans) {
    if (nfirm == null) {
      resolutions.push({ status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_not_found' })
      continue
    }
    const database = executor ?? await getDbPool()
    names ??= await loadEducationLevelNames(database)
    // Используем последовательные запросы и для ещё не зафиксированной серии.
    resolutions.push(await resolveEducPlanLevel(id, nfirm, database, names))
  }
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
