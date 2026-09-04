import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { getApplicationFetchPlanDisciplinesSql } from './fetch-plan-disciplines'

const read = (relativePath: string) => readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('plan discipline query resolves the course semester through Graph', () => {
  const query = read('sql/fetch_plan_disciplines.sql')

  assert.match(query, /FROM dbo\.Graph g/)
  assert.match(query, /g\.FK_Plan = @PrK_Plan/)
  assert.match(query, /g\.Course = @Course/)
  assert.match(query, /ROW_NUMBER\(\) OVER \(ORDER BY distinctTerms\.Term\)/)
  assert.doesNotMatch(query, /\(@Course - 1\) \* 2 \+ @SemesterInCourse/)
})

test('canonical SQL is self-contained in SSMS and strips only test input declarations in the app', () => {
  const query = read('sql/fetch_plan_disciplines.sql')
  const applicationQuery = getApplicationFetchPlanDisciplinesSql()

  assert.match(query, /-- TEST_PARAMS_BEGIN[\s\S]*@NFirm INT = 1[\s\S]*@PrK_Plan INT = 671/)
  assert.match(query, /@AcademicYear INT = 2026[\s\S]*@Course INT = 1[\s\S]*@SemesterInCourse INT = 1/)
  assert.doesNotMatch(applicationQuery, /TEST_PARAMS_(?:BEGIN|END)/)
  assert.doesNotMatch(applicationQuery, /@NFirm INT = 1/)
  assert.match(applicationQuery, /DECLARE @YearEnter INT/)
  assert.match(applicationQuery, /DECLARE @NumTerm INT/)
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
  const executor = read('lib/fetch-plan-disciplines.ts')

  assert.match(actions, /subPlanId\?: number \| null/)
  assert.match(actions, /params\.subPlanId == null \? null : Number\(params\.subPlanId\)/)
  assert.match(actions, /fetchPlanDisciplineRows\(\{/)
  assert.match(executor, /\.input\('Sub_Plan_ID', sql\.Int, input\.subPlanId \?\? null\)/)
  assert.doesNotMatch(page, /fetchPlanDisciplines\(\{[^}]*subPlanId:/)
})

test('all plan-load consumers use the shared canonical executor', () => {
  const executor = read('lib/fetch-plan-disciplines.ts')
  const actions = read('app/educplans/actions.ts')
  const subjects = read('lib/subjects.ts')
  const flows = read('lib/load-plan-flows.ts')

  assert.match(executor, /sql[^\r\n]*fetch_plan_disciplines\.sql/)
  assert.match(executor, /TEST_PARAMS_BEGIN\/TEST_PARAMS_END/)
  assert.match(actions, /fetchPlanDisciplineRows/)
  assert.doesNotMatch(actions, /FROM dbo\.Comp_Term/)
  assert.doesNotMatch(actions, /\.filter\(\(subplan\) => subplan\.activeStudents > 0\)/)
  assert.match(subjects, /fetchPlanDisciplineRows/)
  assert.match(flows, /fetchPlanDisciplineRows/)
  assert.match(flows, /rawLoadRows:\s*disciplineRows\.map/)
  assert.doesNotMatch(flows, /rawLoadRows\.(?:filter|flatMap)/)
})

test('the removed duplicate plan-load query is not referenced anywhere', () => {
  const removedName = ['fetch', 'plan', 'flow', 'loads.sql'].join('_')
  assert.equal(existsSync(path.join(process.cwd(), 'sql', removedName)), false)

  const sourceFiles = ['app', 'docs', 'lib', 'scripts', 'sql'].flatMap((root) =>
    readdirSync(path.join(process.cwd(), root), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => /\.(?:ts|tsx|js|mjs|md|sql)$/.test(file))
  )
  for (const file of sourceFiles) assert.equal(readFileSync(file, 'utf8').includes(removedName), false, file)
})
