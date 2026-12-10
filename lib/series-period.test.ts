import assert from 'node:assert/strict'
import test from 'node:test'

import { isoDateOnly } from './date-only.ts'
import { buildSeriesOccurrenceDates } from './series-occurrence-dates.ts'
import { activeLessonsOutsidePeriod, assertActiveLessonsInsidePeriod, calculatePeriodWeeks } from './series-period.ts'

test('SQL date-only values keep their local calendar date', () => {
  assert.equal(isoDateOnly(new Date(2026, 8, 1)), '2026-09-01')
  assert.equal(isoDateOnly('2026-09-01T00:00:00'), '2026-09-01')
})

test('period weeks use the inclusive calendar range', () => {
  assert.equal(calculatePeriodWeeks('2026-09-01', '2027-01-04'), 18)
  assert.equal(calculatePeriodWeeks('2026-09-01', '2026-12-21'), 16)
  assert.equal(calculatePeriodWeeks('2026-09-01', '2026-11-23'), 12)
  assert.equal(calculatePeriodWeeks('2026-09-02', '2026-09-01'), null)
  assert.equal(calculatePeriodWeeks('2026-02-30', '2026-03-01'), null)
})

test('a Monday series starts after a Tuesday period boundary', () => {
  const dates = buildSeriesOccurrenceDates({
    startDate: '2026-09-01',
    endDate: '2027-01-04',
    dayOfWeek: 0,
    weeksCount: 18
  })
  assert.equal(dates[0]?.date, '2026-09-07')
  assert.equal(dates.at(-1)?.date, '2026-12-28')
  assert.equal(dates.length, 17)
  assert.equal(dates.some((item) => item.date === '2026-08-31'), false)
})

test('a Tuesday series may start exactly on the period boundary', () => {
  const dates = buildSeriesOccurrenceDates({
    startDate: '2026-09-01',
    endDate: '2026-12-29',
    dayOfWeek: 1,
    weeksCount: 18
  })
  assert.equal(dates[0]?.date, '2026-09-01')
  assert.equal(dates.length, 18)
})

test('recurrence respects skipped weeks and the calendar year boundary', () => {
  assert.deepEqual(buildSeriesOccurrenceDates({
    startDate: '2026-12-20',
    endDate: '2027-02-01',
    dayOfWeek: 0,
    weeksCount: 6,
    startWeek: 2,
    endWeek: 6,
    skipWeeks: 1
  }), [
    { date: '2026-12-21', weekNumber: 2 },
    { date: '2027-01-04', weekNumber: 4 },
    { date: '2027-01-18', weekNumber: 6 }
  ])
})

test('out-of-period active lessons are detected while cancelled lessons are ignored', () => {
  const lessons = [
    { date: '2026-08-31' },
    { date: '2026-09-07' },
    { date: '2027-01-05', isCancelled: true }
  ]
  assert.deepEqual(activeLessonsOutsidePeriod(lessons, '2026-09-01', '2027-01-04'), [lessons[0]])
  assert.throws(
    () => assertActiveLessonsInsidePeriod(lessons, '2026-09-01', '2027-01-04'),
    /2026-08-31/
  )
})
