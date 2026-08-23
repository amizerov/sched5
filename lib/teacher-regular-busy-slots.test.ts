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
  assert.match(sql, /ss\.start_week/i)
  assert.match(sql, /ss\.skip_weeks/i)
  assert.match(sql, /s\.id <> @exclude_series_id/i)
  assert.doesNotMatch(sql, /dbo\.Schedule AS/i)
})

test('редактор серии загружает регулярную занятость преподавателей с точным временем', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')
  const grid = read('app/schedule/series/components/ScheduleGrid.tsx')
  const actions = read('app/schedule/series/new/actions.ts')

  assert.match(editor, /getTeacherRegularBusySlots\(/)
  assert.match(editor, /excludeSeriesId: isEditMode/)
  assert.match(editor, /teacherBusySlots=\{teacherBusySlots\}/)
  assert.match(grid, /teacherBusySlots\.forEach/)
  assert.match(grid, /Преподаватель занят/)
  assert.match(grid, /occupiesPair\(busy, dayIndex, slotIndex, pair\)/)
  assert.match(actions, /startTime: toHHmm\(row\.start_time\)/)
  assert.match(actions, /value\.getHours\(\)/)
  assert.match(actions, /value\.getMinutes\(\)/)
  assert.doesNotMatch(actions, /value\.getUTCHours\(\)/)
  assert.doesNotMatch(actions, /value\.getUTCMinutes\(\)/)
  assert.match(actions, /getTeacherRegularBusySlots[\s\S]*?getMsuSchedDbPool\(\)/)
})

test('режим пар проецирует фактическую занятость на интервалы текущей схемы', () => {
  const grid = read('app/schedule/series/components/ScheduleGrid.tsx')

  assert.match(grid, /teacherBusySlots\.some\(\(busy\) => occupiesPair\(busy, dayIndex, slotIndex, pair\)\)/)
  assert.match(grid, /roomBusySlots\.some\(\(busy\) => occupiesPair\(busy, dayIndex, slotIndex, pair\)\)/)
  assert.match(grid, /studentBusySlots[\s\S]*?\.filter\(\(busy\) => occupiesPair\(busy, dayIndex, slotIndex, pair\)\)/)
  assert.match(grid, /const key = `\$\{day\}\|\$\{startTime\}\|\$\{endTime\}`/)
  assert.match(grid, /pairBusyBlocks\.map/)
  assert.match(grid, /\{block\.startTime\}–\{block\.endTime\}/)
  assert.match(grid, /busyPalette\(block\.kinds\)/)
})

test('SQL и редактор показывают регулярную занятость выбранной аудитории', () => {
  const sql = read('sql/fetch_room_regular_busy_slots.sql')
  const editor = read('app/schedule/series/components/seriesEditor.tsx')
  const grid = read('app/schedule/series/components/ScheduleGrid.tsx')
  const actions = read('app/schedule/series/new/actions.ts')

  assert.match(sql, /INNER JOIN dbo\.SeriesSlot AS ss/i)
  assert.match(sql, /ss\.room_id = @room_id/i)
  assert.match(sql, /ss\.is_active = 1/i)
  assert.match(sql, /s\.id <> @exclude_series_id/i)
  assert.doesNotMatch(sql, /dbo\.Schedule AS/i)
  assert.match(actions, /getRoomRegularBusySlots[\s\S]*?getMsuSchedDbPool\(\)/)
  assert.match(editor, /getRoomRegularBusySlots\(/)
  assert.match(editor, /roomBusySlots=\{roomBusySlots\}/)
  assert.match(grid, /Аудитория занята/)
})

test('SQL и редактор показывают студентов, занятых в регулярных сериях', () => {
  const sql = read('sql/fetch_student_regular_busy_slots.sql')
  const editor = read('app/schedule/series/components/seriesEditor.tsx')
  const grid = read('app/schedule/series/components/ScheduleGrid.tsx')
  const actions = read('app/schedule/series/new/actions.ts')

  assert.match(sql, /dbo\.AudienceMember/i)
  assert.match(sql, /dbo\.AudiencePart/i)
  assert.match(sql, /dbo\.x_Series_Audience/i)
  assert.match(sql, /INNER JOIN dbo\.SeriesSlot AS slot/i)
  assert.match(sql, /slot\.is_active = 1/i)
  assert.match(sql, /series\.timetable_id = @timetable_id/i)
  assert.match(sql, /series\.id <> @exclude_series_id/i)
  assert.match(sql, /student_name/i)
  assert.match(sql, /source_slot_id[\s\S]*?slot\.id/i)
  assert.match(sql, /occupancy\.source_slot_id/i)
  assert.match(sql, /occupancy\.start_week/i)
  assert.match(sql, /occupancy\.end_week/i)
  assert.match(sql, /occupancy\.skip_weeks/i)
  assert.doesNotMatch(sql, /MIN\(conflict\.start_time\)/i)
  assert.doesNotMatch(sql, /MAX\(conflict\.end_time\)/i)
  assert.doesNotMatch(sql, /GROUP BY\s+conflict\.day_of_week,\s+conflict\.slot_index/i)
  assert.match(actions, /getStudentRegularBusySlots[\s\S]*?getMsuSchedDbPool\(\)/)
  assert.match(actions, /occupancyDetailsBySourceSlot\.get\(sourceSlotId\)/)
  assert.match(actions, /const sourceSlotId = Number\(row\.source_slot_id\)/)
  assert.match(editor, /getStudentRegularBusySlots\(/)
  assert.match(editor, /studentBusySlots=\{studentBusySlots\}/)
  assert.match(grid, /Студенты заняты/)
  assert.match(grid, /studentBusySlots\.forEach/)
})
