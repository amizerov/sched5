import assert from 'node:assert/strict'
import test from 'node:test'

import {
  defaultOccupancyWeek,
  lessonOccursInOccupancyWeek,
  occupancyDayOfWeek,
  occupancyPoolLabel,
  occupancyWeekNumber,
  occupancyWeekStart,
  occupancyWeekStartForNumber
} from './room-occupancy-period'

test('week numbering starts on the Monday containing pool date_from', () => {
  assert.equal(occupancyWeekStart('2026-09-01'), '2026-08-31')
  assert.equal(occupancyWeekNumber('2026-08-31', '2026-09-01'), 1)
  assert.equal(occupancyWeekNumber('2026-09-07', '2026-09-01'), 2)
})

test('calendar date is converted to the SQL day-of-week convention', () => {
  assert.equal(occupancyDayOfWeek('2026-09-07'), 1)
  assert.equal(occupancyDayOfWeek('2026-09-13'), 7)
  assert.equal(occupancyDayOfWeek('not-a-date'), null)
})

test('default week is current inside the pool and clamped outside it', () => {
  assert.equal(defaultOccupancyWeek('2026-09-01', '2026-12-31', new Date(2026, 11, 1)), '2026-11-30')
  assert.equal(defaultOccupancyWeek('2026-09-01', '2026-12-31', new Date(2027, 0, 10)), '2026-12-28')
})

test('week number maps to the pool week start', () => {
  assert.equal(occupancyWeekStartForNumber(1, '2026-09-01'), '2026-08-31')
  assert.equal(occupancyWeekStartForNumber(2, '2026-09-01'), '2026-09-07')
  assert.equal(occupancyWeekStartForNumber(18, '2026-09-01'), '2026-12-28')
})

test('week range and parity are applied together', () => {
  const lesson = { weekParity: 1, startWeek: 2, endWeek: 5 }
  assert.equal(lessonOccursInOccupancyWeek(lesson, '2026-09-07', '2026-09-01'), false)
  assert.equal(lessonOccursInOccupancyWeek(lesson, '2026-09-14', '2026-09-01'), true)
  assert.equal(lessonOccursInOccupancyWeek(lesson, '2026-10-05', '2026-09-01'), false)
})

test('pool label exposes year and semester', () => {
  assert.equal(occupancyPoolLabel({ name: 'Весна', academicYear: 2026, period: 2 }), 'Весна · 2026/2027 · 2 семестр')
})
