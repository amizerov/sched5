import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { buildPrintableScheduleEvents, type PrintableScheduleSourceRow } from './printable-schedule-report.ts'

function row(patch: Partial<PrintableScheduleSourceRow> = {}): PrintableScheduleSourceRow {
  return {
    scheduleId: 1,
    seriesId: 10,
    seriesName: 'История России',
    classTypeName: 'Лекция',
    dayOfWeek: 0,
    startTime: '08:30',
    endTime: '10:00',
    lessonDate: '2026-09-01',
    roomName: 'А-101',
    audienceNames: 'С-101',
    teacherNames: 'Иванов И.И.',
    ...patch
  }
}

test('semester occurrences with the same factual coordinates become one printable event', () => {
  const events = buildPrintableScheduleEvents([
    row(),
    row({ scheduleId: 2, lessonDate: '2026-09-08' })
  ])
  assert.equal(events.length, 1)
  assert.equal(events[0].occurrenceCount, 2)
  assert.deepEqual(events[0].scheduleIds, [1, 2])
  assert.equal(events[0].firstDate, '2026-09-01')
  assert.equal(events[0].lastDate, '2026-09-08')
})

test('a manual factual time remains a separate printable event', () => {
  const events = buildPrintableScheduleEvents([
    row(),
    row({ scheduleId: 2, lessonDate: '2026-09-08', startTime: '09:00', endTime: '10:30' })
  ])
  assert.equal(events.length, 2)
})

test('report query filters factual schedules by canonical audience education context', () => {
  const source = readFileSync('sql/fetch_printable_course_schedule.sql', 'utf8')
  assert.match(source, /dbo\.Schedule AS sc/)
  assert.match(source, /a\.education_level_id = @education_level_id/)
  assert.match(source, /a\.course_no = @course_no/)
  assert.match(source, /ISNULL\(sc\.is_cancelled, 0\) = 0/)
})
