import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveReportWorkingTimetable } from './report-working-context.ts'

test('report uses the faculty working timetable instead of a previously opened timetable', () => {
  const result = resolveReportWorkingTimetable([
    { id: 10, isWorking: false },
    { id: 20, isWorking: true }
  ])

  assert.equal(result.state, 'ready')
  assert.equal(result.timetable?.id, 20)
})

test('report distinguishes an empty faculty timetable list', () => {
  assert.deepEqual(resolveReportWorkingTimetable([]), {
    state: 'no-timetables',
    timetable: null
  })
})

test('report distinguishes existing timetables without a working assignment', () => {
  assert.deepEqual(resolveReportWorkingTimetable([{ id: 10, isWorking: false }]), {
    state: 'no-working',
    timetable: null
  })
})
