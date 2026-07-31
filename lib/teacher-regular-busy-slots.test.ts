import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')

test('SQL занятости преподавателя читает активные регулярные слоты текущего расписания', () => {
  const sql = read('sql/fetch_teacher_regular_busy_slots.sql')

  assert.match(sql, /INNER JOIN dbo\.x_Prepod_Series AS ps/i)
  assert.match(sql, /INNER JOIN dbo\.SeriesSlot AS ss/i)
  assert.match(sql, /s\.timetable_id = @timetable_id/i)
  assert.match(sql, /ss\.is_active = 1/i)
  assert.match(sql, /s\.id <> @exclude_series_id/i)
  assert.doesNotMatch(sql, /dbo\.Schedule AS/i)
})

test('редактор серии загружает и показывает регулярную занятость преподавателей', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')
  const grid = read('app/schedule/series/components/ScheduleGrid.tsx')
  const actions = read('app/schedule/series/new/actions.ts')

  assert.match(editor, /getTeacherRegularBusySlots\(/)
  assert.match(editor, /excludeSeriesId: isEditMode/)
  assert.match(editor, /teacherBusySlots=\{teacherBusySlots\}/)
  assert.match(grid, /teacherBusy\.length > 0/)
  assert.match(grid, /препод занят/)
  assert.match(actions, /getTeacherRegularBusySlots[\s\S]*?getMsuSchedDbPool\(\)/)
})
