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
    groupIds: [101],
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

test('shared lesson becomes one matrix cell spanning adjacent groups', async () => {
  const { buildPrintableMatrixCells } = await import('./printable-schedule-report.ts')
  const event = buildPrintableScheduleEvents([row({ groupIds: [101, 102] })])[0]
  const cells = buildPrintableMatrixCells([
    { id: 101, name: '101', studentCount: 14 },
    { id: 102, name: '102', studentCount: 15 },
    { id: 103, name: '103', studentCount: 15 }
  ], [event])
  assert.equal(cells[0].colSpan, 2)
  assert.equal(cells[0].events[0].seriesId, event.seriesId)
  assert.equal(cells[1].colSpan, 1)
  assert.deepEqual(cells[1].events, [])
})

test('a manual factual time remains a separate printable event', () => {
  const events = buildPrintableScheduleEvents([
    row(),
    row({ scheduleId: 2, lessonDate: '2026-09-08', startTime: '09:00', endTime: '10:30' })
  ])
  assert.equal(events.length, 2)
})

test('report query filters factual schedules by effective child audience education context', () => {
  const source = readFileSync('sql/fetch_printable_course_schedule.sql', 'utf8')
  assert.match(source, /dbo\.Schedule AS sc/)
  assert.match(source, /ScheduleAudienceTree/)
  assert.match(source, /effective_audience\.education_level_id = @education_level_id/)
  assert.match(source, /effective_audience\.education_form_id = @education_form_id/)
  assert.match(source, /effective_audience\.course_no = @course_no/)
  assert.match(source, /effective_plan\.plan_id = @educ_plan_id/)
  assert.match(source, /ISNULL\(sc\.is_cancelled, 0\) = 0/)
})

test('report columns use canonical NewStud academic groups', () => {
  const source = readFileSync('sql/fetch_printable_report_groups.sql', 'utf8')
  assert.match(source, /msu_sched\.dbo\.AudienceGroup AS ag/)
  assert.match(source, /audience_tree/)
  assert.match(source, /dbo\.Group_Stud AS gs/)
  assert.match(source, /gs\.PrK_Group_Stud = ag\.group_id/)
  assert.match(source, /gs\.Group_Name/)
  assert.doesNotMatch(source, /dbo\.\[Group\]/)
  assert.match(source, /ap\.plan_id = @educ_plan_id/)
})

test('report plan choices come from factual audience plan bindings', () => {
  const source = readFileSync('sql/fetch_printable_report_plans.sql', 'utf8')
  assert.match(source, /msu_sched\.dbo\.AudiencePlan AS ap/)
  assert.match(source, /AudienceTree/)
  assert.match(source, /dbo\.Educ_Plan AS ep/)
  assert.match(source, /a\.education_level_id = @education_level_id/)
  assert.match(source, /a\.education_form_id = @education_form_id/)
  assert.match(source, /a\.course_no = @course_no/)
})

test('report education forms come from canonical audience context', () => {
  const source = readFileSync('sql/fetch_printable_report_forms.sql', 'utf8')
  assert.match(source, /a\.education_form_id AS form_id/)
  assert.match(source, /AudienceTree/)
  assert.match(source, /dbo\.Educ_Form AS ef/)
  assert.match(source, /a\.education_level_id = @education_level_id/)
})
