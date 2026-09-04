import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const read = (relativePath: string) => readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('plan discipline query resolves the course semester through Graph', () => {
  const query = read('sql/fetch_plan_disciplines.sql')

  assert.match(query, /FROM dbo\.Graph g/)
  assert.match(query, /g\.FK_Plan = @PrK_Plan/)
  assert.match(query, /g\.Course = @Course/)
  assert.match(query, /ROW_NUMBER\(\) OVER \(ORDER BY distinctTerms\.Term\)/)
  assert.doesNotMatch(query, /\(@Course - 1\) \* 2 \+ @SemesterInCourse/)
})

test('plan discipline query keeps every component identity and treats Bloc as optional', () => {
  const query = read('sql/fetch_plan_disciplines.sql')

  assert.match(query, /LEFT JOIN dbo\.Bloc b/)
  assert.match(query, /cr\.PrK_Sub_Plan AS PrK_Sub_Plan/)
  assert.match(query, /cr\.PrK_Subject_Order AS PrK_Subject_Order/)
  assert.match(query, /cr\.PrK_Comp_Term AS PrK_Comp_Term/)
  assert.match(query, /@Sub_Plan_ID IS NULL\s+OR ct\.FK_Sub_Plan = @Sub_Plan_ID/)
})

test('educplans backend filters a subplan only when the caller explicitly supplies it', () => {
  const actions = read('app/educplans/actions.ts')
  const page = read('app/educplans/page.tsx')

  assert.match(actions, /subPlanId\?: number \| null/)
  assert.match(actions, /params\.subPlanId == null \? null : Number\(params\.subPlanId\)/)
  assert.match(actions, /\.input\('Sub_Plan_ID', sql\.Int, explicitSubPlanId\)/)
  assert.doesNotMatch(page, /fetchPlanDisciplines\(\{[^}]*subPlanId:/)
})
