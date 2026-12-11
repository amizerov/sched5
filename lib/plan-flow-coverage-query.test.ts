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

test('runtime coverage resolves local audience types and stream parts', () => {
  const source = readFileSync('sql/fetch_plan_flow_runtime.sql', 'utf8')

  assert.match(source, /a\.AudienceType AS audience_type/)
  assert.match(source, /COALESCE\(NULLIF\(LTRIM\(RTRIM\(a\.\[Name\]\)/)
  assert.match(source, /AS audience_name/)
  assert.match(source, /sourceGroup\.group_name/)
  assert.match(source, /group_names/)
  assert.match(source, /CAST\(NULL AS int\) AS part_parent_audience_id/)
  assert.doesNotMatch(source, /MIN\(part\.parent_audience_id\)/)
  assert.match(source, /SELECT DISTINCT[\s\S]*part\.parent_audience_id[\s\S]*part\.child_audience_id/)
  assert.match(source, /groupSource\.group_names/)
  assert.match(source, /FROM dbo\.AudiencePart AS part/)
  assert.match(source, /child\.id AS group_id/)
  assert.match(source, /#AudienceGroupMembers/)
  assert.match(source, /COUNT\(DISTINCT groupMember\.group_id\) AS group_count/)
  assert.doesNotMatch(source, /COUNT\(DISTINCT groupLink\.group_id\) AS group_count/)
  assert.match(readFileSync('lib/load-plan-flows.ts', 'utf8'), /resolveGroupCoverageInput/)
  assert.match(readFileSync('lib/load-plan-flows.ts', 'utf8'), /scheduleRows/)
})

test('lightweight coverage expands local groups through AudiencePart', () => {
  const source = readFileSync('sql/fetch_plan_flow_coverage.sql', 'utf8')

  assert.match(source, /groupSource\.group_id/)
  assert.match(source, /INNER JOIN dbo\.Audience AS child/)
  assert.match(source, /child\.AudienceType = N'group'/)
  assert.match(source, /SELECT audience\.id\s+WHERE audience\.AudienceType = N'group'/)
})
