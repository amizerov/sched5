import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (relativePath: string) => readFileSync(relativePath, 'utf8')

test('a subplan with disciplines stays available when its contingent is zero', () => {
  const actions = read('app/educplans/actions.ts')

  assert.match(actions, /const canSchedule = subjectCount > 0/)
  assert.doesNotMatch(actions, /const canSchedule = activeStudents > 0/)
  assert.doesNotMatch(actions, /Нет активных студентов/)
  assert.match(actions, /subjectCount <= 0[\s\S]*?Нет актуальных предметов/)
})

test('subplan lists explain an unassigned ordinary-subplan contingent', () => {
  const timetablePlans = read('app/schedule/timetable/components/educplans.tsx')
  const educPlans = read('app/educplans/page.tsx')

  assert.match(timetablePlans, /!isMainSubplan && activeStudents <= 0/)
  assert.match(timetablePlans, /Контингент не распределён/)
  assert.doesNotMatch(timetablePlans, /нет подпланов с активными студентами/i)
  assert.match(educPlans, /Number\(subPlanNumber\) > 0 && groupCount <= 0 && studentCount <= 0/)
  assert.match(educPlans, /Контингент подплана не распределён/)
})

test('plan loads distinguish unassigned ordinary subplans from an empty main plan', () => {
  const planFlows = read('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx')

  assert.match(planFlows, /cluster\.groupCount <= 0[\s\S]*?cluster\.distinctStudentCount <= 0/)
  assert.match(planFlows, /cluster\.loads\.some\(\(load\) => Number\(load\.subPlanNum\) > 0\)/)
  assert.match(planFlows, /Контингент подплана не распределён/)
})

test('backend exposes group count and subplan number required by the labels', () => {
  const actions = read('app/educplans/actions.ts')

  assert.match(actions, /activeGroups: row\.Active_Groups == null \? 0 : Number\(row\.Active_Groups\)/)
  assert.match(actions, /subPlanNumber: row\.Sub_Plan_Num == null \? null : Number\(row\.Sub_Plan_Num\)/)
})
