import assert from 'node:assert/strict'
import test from 'node:test'

import { buildScheduleBoardUnassignedOccurrences } from './schedule-board-unassigned-placement.ts'

test('builds weekly occurrences from the first Monday of the series period', () => {
  const result = buildScheduleBoardUnassignedOccurrences({
    startDate: '2025-09-01',
    endDate: '2025-09-30',
    weeksCount: 4,
    startWeek: 1,
    skipWeeks: 0,
    dayOfWeek: 2,
    startTime: '12:00',
    endTime: '13:30'
  })

  assert.deepEqual(result.map((item) => item.lessonDate), [
    '2025-09-03',
    '2025-09-10',
    '2025-09-17',
    '2025-09-24'
  ])
  assert.deepEqual(result.map((item) => item.occurrenceNo), [1, 2, 3, 4])
})

test('respects start week, skipped weeks and period end', () => {
  const result = buildScheduleBoardUnassignedOccurrences({
    startDate: '2025-09-03',
    endDate: '2025-10-10',
    weeksCount: 8,
    startWeek: 2,
    skipWeeks: 1,
    dayOfWeek: 0,
    startTime: '08:30',
    endTime: '10:00'
  })

  assert.deepEqual(result.map((item) => item.lessonDate), [
    '2025-09-08',
    '2025-09-22',
    '2025-10-06'
  ])
  assert.deepEqual(result.map((item) => item.occurrenceNo), [2, 4, 6])
})

test('rejects an incomplete calendar or invalid interval', () => {
  assert.deepEqual(buildScheduleBoardUnassignedOccurrences({
    startDate: '',
    weeksCount: 18,
    dayOfWeek: 0,
    startTime: '10:00',
    endTime: '08:30'
  }), [])
})
