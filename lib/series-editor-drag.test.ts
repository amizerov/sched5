import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('series editor uses one absolute timeline and bell schemes only as guides', () => {
  const grid = readFileSync(
    'app/schedule/series/components/ScheduleGrid.tsx',
    'utf8'
  )
  const editor = readFileSync(
    'app/schedule/series/components/seriesEditor.tsx',
    'utf8'
  )

  assert.doesNotMatch(grid, /const START_HOUR = 8/)
  assert.doesNotMatch(grid, /const END_HOUR = 20/)
  assert.match(grid, /function resolveTimelineScale\(timeSlots: TimeSlot\[\]\)/)
  assert.match(grid, /Math\.min\(\.\.\.intervals\.map\(\(slot\) => slot\.startMinutes\)\)/)
  assert.match(grid, /Math\.max\(\.\.\.intervals\.map\(\(slot\) => slot\.endMinutes\)\)/)
  assert.match(grid, /visibleBoundaryTimes\.map/)
  assert.doesNotMatch(grid, /hours\.map/)
  assert.match(grid, /Math\.round\(rawMinutes\)/)
  assert.match(grid, /timeGeometry\(placement\.startTime, placement\.endTime, timelineScale\)/)
  assert.match(editor, /type="time" step=\{60\}/)
  assert.match(editor, /startTime: placementDraft\.startTime/)
  assert.match(editor, /<BellScheme/)
  assert.match(editor, /selectedSchedule=\{showBellGuides \? selectedBellSchedule : 'free'\}/)
  assert.match(editor, /setShowBellGuides\(false\)/)
  assert.match(editor, /setShowBellGuides\(true\)/)
  assert.doesNotMatch(editor, /applyBellScheduleTimes/)
  assert.doesNotMatch(editor, /handleGridModeChange[\s\S]{0,500}setPlacements/)
  assert.doesNotMatch(grid, /viewMode/)
  assert.match(grid, /onMovePlacement/)
  assert.match(grid, /onResizePlacement/)
  assert.match(grid, /const DRAG_THRESHOLD_PX = 4/)
  assert.match(grid, /event\.preventDefault\(\)/)
  assert.match(grid, /previewRef\.current = nextPreview/)
  assert.match(grid, /onPointerCancel=\{cancelInteraction\}/)
  assert.match(grid, /select-none/)
  assert.match(grid, /mode: 'move' \| 'resize-start' \| 'resize-end'/)
  assert.match(grid, /const BELL_SNAP_THRESHOLD_MINUTES = 5/)
  assert.equal((grid.match(/snapMinuteToBellBoundary\(point\.minute, bellBoundaryMinutes, BELL_SNAP_THRESHOLD_MINUTES\)/g) ?? []).length, 2)
  assert.match(grid, /snapIntervalToBellBoundary\(rawStartMinutes, rawStartMinutes \+ interaction\.durationMinutes, bellBoundaryMinutes, BELL_SNAP_THRESHOLD_MINUTES\)/)
  assert.match(grid, /showBellGuides[\s\S]*?snapMinuteToBellBoundary/)
  assert.match(grid, /resizeActive \? '!cursor-ns-resize \[&_\*\]:!cursor-ns-resize'/)
  assert.match(grid, /aria-label="Изменить время начала"/)
  assert.match(grid, /aria-label="Изменить время окончания"/)
  assert.equal((grid.match(/style=\{\{ cursor: 'ns-resize' \}\}/g) ?? []).length, 2)
  assert.match(grid, /preview\.day === dayIndex/)
  assert.doesNotMatch(grid, /gridColumn: preview\.day \+ 2/)
  assert.match(grid, /selectedPlacements\.filter\(\(placement\) => placement\.day === dayIndex\)/)
  assert.doesNotMatch(grid, /renderedPlacements/)
  assert.match(grid, /const TIME_COLUMN_WIDTH = 48/)
  assert.match(editor, /showBellGuides=\{showBellGuides\}/)
  assert.match(editor, /return getTimeSlotsByScheduleId\(selectedBellSchedule, bellSchedules\)/)
  assert.match(grid, /key=\{`scale-pair-/)
  assert.doesNotMatch(grid, /<span className="absolute left-1 top-0\.5[\s\S]*?\{guide\.number \? `\$\{guide\.number\} пара/)
  assert.match(grid, /durationMinutes:[\s\S]*endMinutes - startMinutes/)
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
  assert.match(editor, /Контекст занятия[\s\S]*Ресурсы занятия[\s\S]*Преподаватели[\s\S]*Составы слушателей[\s\S]*Аудитория[\s\S]*Обозначения/)
  assert.match(editor, /md:grid-cols-\[140px_210px\][\s\S]*День[\s\S]*Время занятия/)
  assert.match(editor, /md:grid-cols-\[190px_minmax\(220px,1fr\)\][\s\S]*Недели[\s\S]*Периодичность/)
  assert.match(grid, /flex h-full min-h-0 select-none flex-col overflow-hidden/)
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
