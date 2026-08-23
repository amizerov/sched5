import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('series editor switches between bell pairs and a free time grid', () => {
  const grid = readFileSync(
    'app/schedule/series/components/ScheduleGrid.tsx',
    'utf8'
  )
  const editor = readFileSync(
    'app/schedule/series/components/seriesEditor.tsx',
    'utf8'
  )

  assert.match(grid, /const START_HOUR = 8/)
  assert.match(grid, /const END_HOUR = 20/)
  assert.match(grid, /Math\.round\(rawMinutes \/ 30\) \* 30/)
  assert.match(grid, /placement\.startTime \|\| fallback\?\.startTime/)
  assert.match(editor, /type="time" step=\{300\}/)
  assert.match(editor, /targetSlot\.startTime = placementDraft\.startTime/)
  assert.match(editor, /<BellScheme/)
  assert.match(editor, /selectedSchedule=\{isFreeTimeGrid \? 'free' : selectedBellSchedule\}/)
  assert.match(editor, /viewMode=\{isFreeTimeGrid \? 'free' : 'pairs'\}/)
  assert.match(
    editor,
    /if \(selection === selectedBellSchedule\) \{\s*setIsFreeTimeGrid\(false\)\s*return\s*\}/
  )
  assert.match(grid, /viewMode === 'pairs'/)
  assert.match(grid, /\{slotIndex \+ 1\} пара/)
  assert.match(editor, /pageClassName="h-\[100dvh\] min-h-0 overflow-hidden"/)
  assert.match(editor, /mainClassName="flex h-full min-h-0 max-w-none flex-col overflow-hidden/)
  assert.match(editor, /showFooter=\{false\}/)
  assert.match(editor, /width="full"/)
  assert.match(editor, /Учебный план: <strong[^>]*>\{seriesCtx\.educPlanName/)
  assert.match(editor, /Предмет: <strong[^>]*>\{formData\.subject/)
  assert.match(editor, /seriesCtx\.planFlow\.groups\.map\(\(group\) => group\.groupName/)
  assert.match(editor, /contextGroupCount <= 2/)
  assert.match(editor, /\['Группы', contextGroupsLabel\]/)
  assert.match(editor, /label === 'Группы' && contextGroupNamesLabel/)
  assert.match(editor, /col-span-2 break-words/)
  assert.match(editor, /lg:grid-cols-\[300px_minmax\(0,1fr\)\]/)
  assert.match(editor, /Контекст серии[\s\S]*Ресурсы серии[\s\S]*Преподаватели[\s\S]*Составы слушателей[\s\S]*Аудитория[\s\S]*Обозначения/)
  assert.match(editor, /md:grid-cols-\[140px_210px\][\s\S]*День[\s\S]*Время занятия/)
  assert.match(editor, /md:grid-cols-\[190px_minmax\(220px,1fr\)\][\s\S]*Недели[\s\S]*Периодичность/)
  assert.match(grid, /flex h-full min-h-0 flex-col overflow-hidden/)
  assert.match(grid, /overflow-x-auto overflow-y-hidden/)
  assert.doesNotMatch(grid, /const GRID_HEIGHT/)
  assert.doesNotMatch(grid, /Нажмите на свободное место сетки/)
})

test('series template synchronization persists changed coordinates of a stable slot', () => {
  const actions = readFileSync(
    'app/schedule/series/new/actions.ts',
    'utf8'
  )

  assert.match(
    actions,
    /UPDATE msu_sched\.dbo\.SeriesSlot\s+SET day_of_week = @day_of_week,\s+slot_index = @slot_index,\s+paraNum_id = @paraNum_id/
  )
})

test('existing placements load their factual time instead of bell scheme time', () => {
  const actions = readFileSync(
    'app/schedule/series/[id]/actions.ts',
    'utf8'
  )

  assert.match(
    actions,
    /pn\.Number AS para_number,\s+ss\.start_time,\s+ss\.end_time,/
  )
  assert.doesNotMatch(actions, /COALESCE\(bp\.startTime, ss\.start_time\)/)
  assert.doesNotMatch(actions, /COALESCE\(bp\.endTime, ss\.end_time\)/)
})
