import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('education plan cards use the lightweight coverage loader', () => {
  const actions = readFileSync('app/schedule/timetable/actions.ts', 'utf8')
  const loader = readFileSync('lib/load-plan-flows.ts', 'utf8')

  assert.match(actions, /loadPlanFlowCoverageSummaryShared\(/)
  assert.doesNotMatch(actions, /loadPlanFlowsShared\(/)
  assert.match(loader, /export async function loadPlanFlowCoverageSummary/)
  assert.match(loader, /fetch_plan_flow_coverage\.sql/)
})

test('lightweight coverage SQL reads only assignments, students and factual hours', () => {
  const source = readFileSync('sql/fetch_plan_flow_coverage.sql', 'utf8')

  assert.match(source, /-- APP_QUERY_BEGIN/)
  assert.match(source, /INTO #CoverageLinks/)
  assert.match(source, /INTO #CoverageSeriesHours/)
  assert.match(source, /INTO #CoverageStudents/)
  assert.match(source, /dbo\.x_Series_PlanLoad/)
  assert.match(source, /dbo\.Schedule/)
  assert.match(source, /dbo\.AudienceMember/)
  assert.doesNotMatch(source, /dbo\.SeriesSlot/)
  assert.doesNotMatch(source, /dbo\.Prepod/)
  assert.doesNotMatch(source, /FOR XML/)
})
