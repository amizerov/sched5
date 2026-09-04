import { readFileSync } from 'node:fs'
import path from 'node:path'
import sql from 'mssql'
import { getDbPool } from './db'

export type FetchPlanDisciplineRowsInput = {
  nFirm: number
  planId: number
  subPlanId?: number | null
  academicYear: number
  course: number
  semesterInCourse: number
}

export type PlanDisciplineRawRow = Record<string, unknown>

const sqlPath = path.join(process.cwd(), 'sql', 'fetch_plan_disciplines.sql')
const productionSql = process.env.NODE_ENV === 'production'
  ? readFileSync(sqlPath, 'utf8')
  : null

export function getApplicationFetchPlanDisciplinesSql(): string {
  const source = productionSql ?? readFileSync(sqlPath, 'utf8')
  const beginMarker = /^-- TEST_PARAMS_BEGIN\s*$/m
  const endMarker = /^-- TEST_PARAMS_END\s*$/m
  const begin = beginMarker.exec(source)
  const end = endMarker.exec(source)

  if (!begin || begin.index == null || !end || end.index == null || end.index <= begin.index) {
    throw new Error('fetch_plan_disciplines.sql must contain one TEST_PARAMS_BEGIN/TEST_PARAMS_END block')
  }

  const blockEnd = end.index + end[0].length
  return `${source.slice(0, begin.index)}${source.slice(blockEnd)}`
}

export async function fetchPlanDisciplineRows(
  input: FetchPlanDisciplineRowsInput
): Promise<PlanDisciplineRawRow[]> {
  const pool = await getDbPool()
  const result = await pool.request()
    .input('NFirm', sql.Int, input.nFirm)
    .input('PrK_Plan', sql.Int, input.planId)
    .input('Sub_Plan_ID', sql.Int, input.subPlanId ?? null)
    .input('AcademicYear', sql.Int, input.academicYear)
    .input('Course', sql.Int, input.course)
    .input('SemesterInCourse', sql.Int, input.semesterInCourse)
    .query(getApplicationFetchPlanDisciplinesSql())

  return ((result.recordset ?? []) as PlanDisciplineRawRow[]).map((row) => ({ ...row }))
}
