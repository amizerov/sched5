import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (relativePath: string) => readFileSync(relativePath, 'utf8')

test('active subplans are scoped by firm and plan, never by contingent size', () => {
  const query = read('sql/fetch_active_subplans.sql')
  const actions = read('app/educplans/actions.ts')

  assert.match(query, /WHERE sp\.NFirm = @NFirm\s+AND sp\.FK_Plan = @PrK_Plan/)
  assert.match(query, /ISNULL\(sp\.IsExt, 0\) <> 55/)
  assert.doesNotMatch(query, /OR sa\.Active_Students > 0/)
  assert.doesNotMatch(query, /WHERE[\s\S]*?Active_Students > 0[\s\S]*?ORDER BY\s+sp\.Sub_Plan_Num/)
  assert.match(actions, /fetchSubplans\(nFirm: number, planId: number/)
  assert.match(actions, /\.input\('NFirm', sql\.Int, nFirm\)/)
})

test('ordinary subplan membership accepts either physical group or Entrant_Subplan', () => {
  const activeSubplans = read('sql/fetch_active_subplans.sql')
  const disciplines = read('sql/fetch_plan_disciplines.sql')
  const listeners = read('sql/fetch_plan_flow_listeners.sql')

  assert.match(activeSubplans, /planStudent\.Physical_Sub_Plan_ID = sp\.PrK_Sub_Plan\s+OR EXISTS[\s\S]*?dbo\.Entrant_Subplan/)
  assert.match(disciplines, /planEntrant\.Physical_Sub_Plan_ID = subPlan\.PrK_Sub_Plan\s+OR EXISTS[\s\S]*?dbo\.Entrant_Subplan/)
  assert.match(listeners, /planStudent\.physical_sub_plan_id = subPlan\.PrK_Sub_Plan\s+OR EXISTS[\s\S]*?dbo\.Entrant_Subplan/)
})

test('membership sets deduplicate students that have both subplan links', () => {
  const activeSubplans = read('sql/fetch_active_subplans.sql')
  const disciplines = read('sql/fetch_plan_disciplines.sql')
  const listeners = read('sql/fetch_plan_flow_listeners.sql')

  assert.match(activeSubplans, /INSERT INTO #StudentSubplans[\s\S]*?SELECT DISTINCT[\s\S]*?planStudent\.PrK_Entrant/)
  assert.match(activeSubplans, /COUNT\(DISTINCT membership\.PrK_Entrant\) AS Active_Students/)
  assert.match(disciplines, /StudentSubplans AS[\s\S]*?SELECT DISTINCT[\s\S]*?planEntrant\.PrK_Entrant/)
  assert.match(disciplines, /COUNT\(DISTINCT membership\.PrK_Entrant\) AS Student_Count/)
  assert.match(listeners, /SubPlanListeners AS[\s\S]*?SELECT DISTINCT[\s\S]*?planStudent\.student_id/)
})

test('main subplan uses all active plan entrants and groups use composite identity', () => {
  const activeSubplans = read('sql/fetch_active_subplans.sql')
  const disciplines = read('sql/fetch_plan_disciplines.sql')
  const listeners = read('sql/fetch_plan_flow_listeners.sql')

  assert.match(activeSubplans, /sp\.Sub_Plan_Num = 0\s+OR planStudent\.Physical_Sub_Plan_ID/)
  assert.match(disciplines, /PlanStudents AS[\s\S]*?FROM PlanEntrants/)
  assert.match(disciplines, /WHEN cr\.Sub_Plan_Num = 0 THEN ISNULL\(ps\.Student_Count, 0\)/)
  assert.match(listeners, /subPlan\.Sub_Plan_Num = 0\s+OR/)
  assert.match(activeSubplans, /GroupMembership AS[\s\S]*?PrK_Group_Stud,[\s\S]*?Owner_Group/)
  assert.match(disciplines, /SubPlanGroupMembership AS[\s\S]*?PrK_Group_Stud,[\s\S]*?Owner_Group/)
})

test('discipline components survive zero contingent and share active status semantics with listeners', () => {
  const disciplines = read('sql/fetch_plan_disciplines.sql')
  const listeners = read('sql/fetch_plan_flow_listeners.sql')

  assert.match(disciplines, /LEFT JOIN SubPlanStudents sps/)
  assert.match(disciplines, /sps\.PrK_Sub_Plan = cr\.PrK_Sub_Plan/)
  assert.doesNotMatch(disciplines, /INNER JOIN SubPlanStudents/)
  assert.match(disciplines, /ELSE ISNULL\(sps\.Student_Count, 0\)/)
  assert.match(disciplines, /ELSE ISNULL\(sps\.Group_Count, 0\)/)
  assert.doesNotMatch(disciplines, /datediff\s*\(/i)
  for (const query of [disciplines, listeners]) {
    assert.match(query, /rn = 1/)
    assert.match(query, /FK_Status_Type IN \(1, 2, 3, 4, 5, 9\)/)
  }
})
