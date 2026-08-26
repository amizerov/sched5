import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { formatSeriesSlotTimeRange } from './series-slot-display'

test('pairless series slot is displayed by its factual time range', () => {
  assert.equal(formatSeriesSlotTimeRange('09:30', '11:15'), '9:30 - 11:15')
})

test('series list uses time only when the pair number is absent', () => {
  const list = readFileSync('app/schedule/series/components/SeriesList.tsx', 'utf8')
  const planFlows = readFileSync('app/schedule/timetable/[id]/flows/PlanFlowsClient.tsx', 'utf8')
  const actions = readFileSync('app/schedule/series/actions.ts', 'utf8')
  const runtimeSql = readFileSync('sql/fetch_plan_flow_runtime.sql', 'utf8')

  assert.match(list, /slot\.pairNumber == null[\s\S]*?formatSeriesSlotTimeRange\(slot\.startTime, slot\.endTime\)/)
  assert.doesNotMatch(list, /пара не указана/)
  assert.match(planFlows, /slot\.pairNumber == null[\s\S]*?formatSeriesSlotTimeRange\(slot\.startTime, slot\.endTime\)/)
  assert.doesNotMatch(planFlows, /пара не указана/)
  assert.match(actions, /CONVERT\(CHAR\(5\), ss\.start_time, 108\) AS start_time/)
  assert.match(actions, /CONVERT\(CHAR\(5\), ss\.end_time, 108\) AS end_time/)
  assert.match(runtimeSql, /CONVERT\(CHAR\(5\), seriesSlot\.start_time, 108\) AS start_time/)
  assert.match(runtimeSql, /CONVERT\(CHAR\(5\), seriesSlot\.end_time, 108\) AS end_time/)
})
