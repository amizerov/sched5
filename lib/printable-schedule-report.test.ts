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
  assert.match(source, /CREATE TABLE #RelevantPlan/)
  assert.match(source, /IF @educ_plan_id IS NULL[\s\S]*?SELECT DISTINCT ap\.plan_id/)
  assert.match(source, /relevant_plan\.plan_id = effective_plan\.plan_id/)
  assert.match(source, /ISNULL\(sc\.is_cancelled, 0\) = 0/)
})

test('printable report keeps a lesson when its teacher list is empty', () => {
  const source = readFileSync('app/reports/ReportsPageClient.tsx', 'utf8')
  assert.match(source, /event\.teacherNames \|\| 'Преподаватель не назначен'/)
})

test('report columns use active canonical NewStud academic groups even without schedules', () => {
  const source = readFileSync('sql/fetch_printable_report_groups.sql', 'utf8')
  assert.match(source, /dbo\.Plan_Year_Enter AS pye/)
  assert.match(source, /dbo\.Group_Stud AS gs/)
  assert.match(source, /pye\.FK_Plan = @educ_plan_id/)
  assert.match(source, /pye\.Year_Enter = @year_enter/)
  assert.match(source, /gs\.Group_Name/)
  assert.match(source, /dbo\.Status AS st/)
  assert.doesNotMatch(source, /dbo\.\[Group\]/)
})

test('report plan choices use the active academic-plan loader', () => {
  const source = readFileSync('app/reports/actions.ts', 'utf8')
  assert.match(source, /listEducPlansForTimetable/)
  assert.match(source, /yearStudy: values\[1\]/)
  assert.match(source, /numTerm: \(values\[5\] - 1\) \* 2 \+ values\[2\]/)
  assert.match(source, /educLevelId: values\[3\]/)
  assert.match(source, /fkFormEduc: values\[4\]/)
})

test('report education forms come from active academic plans instead of schedules', () => {
  const source = readFileSync('app/reports/actions.ts', 'utf8')
  assert.match(source, /export async function loadPrintableReportForms/)
  assert.match(source, /listEducPlansForTimetable/)
  assert.match(source, /numTerm: \(values\[4\] - 1\) \* 2 \+ values\[2\]/)
  assert.match(source, /educLevelId: values\[3\]/)
  assert.match(source, /plan\.formId/)
  assert.doesNotMatch(source, /fetch_printable_report_forms\.sql/)
})

test('report page describes the complete current context', () => {
  const source = readFileSync('app/reports/ReportsPageClient.tsx', 'utf8')
  const headerSource = readFileSync('components/AppHeader.tsx', 'utf8')
  assert.match(headerSource, /pathname === '\/reports'\) return 'Печатная форма расписания'/)
  assert.doesNotMatch(source, /Печатная форма расписания по группам/)
  assert.doesNotMatch(source, /Контекст отчёта/)
  assert.match(source, />Факультет</)
  assert.match(source, />Рабочее расписание</)
  assert.match(source, />Курс</)
  assert.match(source, />Уровень образования</)
  assert.match(source, />Форма обучения</)
  assert.match(source, /timetable\.academicYear/)
  assert.match(source, /selectedLevel\.name/)
  assert.match(source, /selectedForm\?\.name/)
})

test('report page supports all education plans as a real selection', () => {
  const pageSource = readFileSync('app/reports/ReportsPageClient.tsx', 'utf8')
  const actionSource = readFileSync('app/reports/actions.ts', 'utf8')
  assert.match(pageSource, /<option value="">Все учебные планы<\/option>/)
  assert.doesNotMatch(pageSource, /Выберите учебный план/)
  assert.match(pageSource, /plans\.map\(\(plan\) => plan\.id\)/)
  assert.match(pageSource, /Promise\.all\(selectedPlanIds\.map/)
  assert.match(pageSource, /const mergedGroups = Array\.from\(new Map/)
  assert.match(actionSource, /educPlanId\?: number \| null/)
  assert.match(actionSource, /input\('educ_plan_id', sql\.Int, educPlanId\)/)
})
