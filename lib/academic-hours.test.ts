import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { academicHoursToMinutes, durationToAcademicHours } from './academic-hours.ts'

test('one weekly academic hour lasts 45 minutes', () => {
  assert.equal(academicHoursToMinutes(1), 45)
  assert.equal(durationToAcademicHours(45), 1)
})

test('two academic hours last 90 minutes', () => {
  assert.equal(academicHoursToMinutes(2), 90)
  assert.equal(durationToAcademicHours(90), 2)
})

test('a 95-minute bell-scheme pair covers two academic hours', () => {
  assert.equal(durationToAcademicHours(95), 2)
  assert.equal(durationToAcademicHours(95) * 18, 36)
})

test('a custom duration outside the bell-break tolerance stays fractional', () => {
  assert.equal(durationToAcademicHours(105), 105 / 45)
})

test('18 weekly 45-minute lessons cover 18 academic hours', () => {
  assert.equal(durationToAcademicHours(45) * 18, 18)
})

test('series editor does not replace one weekly hour with a 90-minute lesson every other week', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')

  assert.doesNotMatch(editor, /hoursPerWeek\) === 1 \? 1 : 0/)
  assert.doesNotMatch(editor, /currentHours === 1 \? 1 : 0/)
  assert.doesNotMatch(editor, /hours === 1 \? 1 : 0/)
  assert.match(editor, /defaultLessonDurationMinutes=\{academicHoursToMinutes\(plannedWeeklyHours\)\}/)
  assert.match(grid, /startMinutes \+ durationMinutes/)
})

test('series coverage is calculated from persisted slot workload, not its time interval', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const actions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')

  assert.match(editor, /return slot\.academicHours \* occurrenceCount/)
  assert.match(editor, /Академические часы нагрузки/)
  assert.match(actions, /academic_hours = @academic_hours/)
})
