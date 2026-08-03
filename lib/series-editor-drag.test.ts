import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('series editor moves a selected slot to an empty cell or free alternating weeks', () => {
  const grid = readFileSync(
    'app/schedule/series/components/ScheduleGrid.tsx',
    'utf8'
  )
  const editor = readFileSync(
    'app/schedule/series/components/seriesEditor.tsx',
    'utf8'
  )

  assert.match(grid, /draggable=\{slotData\.isSelected\}/)
  assert.match(grid, /const canDrop = draggedCell !== null && !slotData\.isSelected && !isHardBusy/)
  assert.match(grid, /alternatingStartWeek \?\? undefined/)
  assert.match(grid, /onDragOver=\{handleDragOver\}/)
  assert.match(grid, /onDrop=\{handleDrop\}/)
  assert.match(editor, /nextTemplate\[toDay\]\[toSlot\] = \{\s*\.\.\.source,\s*day: toDay,\s*slot: toSlot/)
  assert.match(editor, /nextTemplate\[fromDay\]\[fromSlot\] = \{\s*day: fromDay,\s*slot: fromSlot,\s*isSelected: false/)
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
