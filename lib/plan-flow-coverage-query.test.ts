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
  assert.match(source, /dbo\.SeriesSlot/)
  assert.doesNotMatch(source, /dbo\.Prepod/)
  assert.doesNotMatch(source, /FOR XML/)
})

test('coverage uses persisted slot workload independently of wall-clock duration', () => {
  const coverageQueries = [
    'sql/fetch_plan_flow_coverage.sql',
    'sql/fetch_plan_flow_runtime.sql',
    'sql/fetch_coverage_series_list.sql'
  ]

  for (const file of coverageQueries) {
    const source = readFileSync(file, 'utf8')
    assert.match(source, /SeriesSlot/i, file)
    assert.match(source, /COALESCE\(seriesSlot\.academic_hours,[\s\S]*?DATEDIFF/i, file)
  }
})
