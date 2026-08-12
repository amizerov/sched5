import { readFileSync } from 'fs'
import path from 'path'
import sql from 'mssql'

let upsertSql: string | null = null
let deleteSql: string | null = null
let lockSql: string | null = null

type SeriesPlanLoadLockInput = {
  timetableId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  compTermId: number
  subjectId: number
  classTypeId: number
  yearEnter: number
  numTerm: number
}

function getUpsertSql(): string {
  return upsertSql ??= readFileSync(path.join(process.cwd(), 'sql', 'upsert_series_plan_load_link.sql'), 'utf8')
}

function getDeleteSql(): string {
  return deleteSql ??= readFileSync(path.join(process.cwd(), 'sql', 'delete_series_plan_load_links.sql'), 'utf8')
}

function getLockSql(): string {
  return lockSql ??= readFileSync(path.join(process.cwd(), 'sql', 'lock_series_plan_load.sql'), 'utf8')
}

function lockKey(input: SeriesPlanLoadLockInput): string {
  return [
    input.timetableId,
    input.facultyId,
    input.educPlanId,
    input.subPlanId,
    input.compTermId,
    input.subjectId,
    input.classTypeId,
    input.yearEnter,
    input.numTerm
  ].map(Number).join(':')
}

export async function lockSeriesPlanLoadAssignments(
  transaction: sql.Transaction,
  inputs: SeriesPlanLoadLockInput[]
): Promise<void> {
  const uniqueInputs = Array.from(new Map(inputs.map((input) => [lockKey(input), input])).entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, input]) => input)

  for (const input of uniqueInputs) {
    const required = Object.values(input)
    if (required.some((value) => !Number.isFinite(Number(value)) || Number(value) <= 0)) {
      throw new Error('Контекст плановой нагрузки заполнен не полностью.')
    }
    await transaction.request()
      .input('timetable_id', sql.Int, input.timetableId)
      .input('nfirm', sql.Int, input.facultyId)
      .input('educ_plan_id', sql.Int, input.educPlanId)
      .input('sub_plan_id', sql.Int, input.subPlanId)
      .input('comp_term_id', sql.Int, input.compTermId)
      .input('subject_id', sql.Int, input.subjectId)
      .input('class_type_id', sql.Int, input.classTypeId)
      .input('year_enter', sql.Int, input.yearEnter)
      .input('num_term', sql.Int, input.numTerm)
      .query(getLockSql())
  }
}

export async function deleteSeriesPlanLoadLinks(transaction: sql.Transaction, seriesId: number): Promise<void> {
  if (!Number.isFinite(seriesId) || seriesId <= 0) return
  await transaction.request()
    .input('series_id', sql.Int, seriesId)
    .query(getDeleteSql())
}

export async function upsertSeriesPlanLoadLink(transaction: sql.Transaction, input: {
  seriesId: number
  timetableId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  compTermId: number
  subjectId: number
  classTypeId: number
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  audienceId?: number | null
}): Promise<void> {
  const required = [
    input.seriesId, input.timetableId, input.facultyId, input.educPlanId, input.subPlanId,
    input.compTermId, input.subjectId, input.classTypeId, input.yearEnter,
    input.numTerm, input.hoursPerWeek, input.weeksCount
  ]
  if (required.some((value) => !Number.isFinite(Number(value)) || Number(value) <= 0)) return

  await lockSeriesPlanLoadAssignments(transaction, [input])

  await transaction.request()
    .input('series_id', sql.Int, input.seriesId)
    .input('timetable_id', sql.Int, input.timetableId)
    .input('nfirm', sql.Int, input.facultyId)
    .input('educ_plan_id', sql.Int, input.educPlanId)
    .input('sub_plan_id', sql.Int, input.subPlanId)
    .input('comp_term_id', sql.Int, input.compTermId)
    .input('subject_id', sql.Int, input.subjectId)
    .input('class_type_id', sql.Int, input.classTypeId)
    .input('year_enter', sql.Int, input.yearEnter)
    .input('num_term', sql.Int, input.numTerm)
    .input('hours_per_week', sql.Decimal(10, 2), input.hoursPerWeek)
    .input('weeks_count', sql.Int, input.weeksCount)
    .input('audience_id', sql.Int, input.audienceId ?? null)
    .query(getUpsertSql())
}
