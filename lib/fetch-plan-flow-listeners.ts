import { readFileSync } from 'node:fs'
import path from 'node:path'
import sql from 'mssql'
import { getDbPool } from './db'

const sqlPath = path.join(process.cwd(), 'sql', 'fetch_plan_flow_listeners.sql')
const productionSql = process.env.NODE_ENV === 'production' ? readFileSync(sqlPath, 'utf8') : null

function getApplicationSql(): string {
  const source = productionSql ?? readFileSync(sqlPath, 'utf8')
  const marker = /^-- APP_QUERY_BEGIN\s*$/m.exec(source)
  if (!marker || marker.index == null) throw new Error('fetch_plan_flow_listeners.sql has no APP_QUERY_BEGIN marker')
  return source.slice(marker.index + marker[0].length).trim()
}

export async function fetchPlanFlowListeners(input: {
  nFirm: number
  planId: number
  yearEnter: number
}): Promise<{ rows: Record<string, unknown>[]; normativeGroupRows: Record<string, unknown>[]; educPlanName: string | null }> {
  const pool = await getDbPool()
  const result = await pool.request()
    .input('nfirm', sql.Int, input.nFirm)
    .input('educ_plan_id', sql.Int, input.planId)
    .input('year_enter', sql.Int, input.yearEnter)
    .query(getApplicationSql())
  const recordsets = (result.recordsets ?? []) as Record<string, unknown>[][]

  return {
    rows: (recordsets[0] ?? []).map((row) => ({ ...row })),
    normativeGroupRows: recordsets[2] ?? [],
    educPlanName: recordsets[1]?.[0]?.educ_plan_name == null
      ? null
      : String(recordsets[1][0].educ_plan_name).trim() || null
  }
}
