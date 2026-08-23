import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { normalizeSeriesPlacementMode } from './series-placement-mode.ts'

test('placement mode accepts only pair and free while legacy values stay null', () => {
  assert.equal(normalizeSeriesPlacementMode('pair'), 'pair')
  assert.equal(normalizeSeriesPlacementMode('free'), 'free')
  assert.equal(normalizeSeriesPlacementMode(null), null)
  assert.equal(normalizeSeriesPlacementMode('standard'), null)
})

test('placement mode migration is nullable, idempotent and does not backfill legacy rows', () => {
  const migration = readFileSync('sql/add_series_slot_placement_mode.sql', 'utf8')

  assert.match(migration, /COL_LENGTH\(N'dbo\.SeriesSlot', N'placement_mode'\) IS NULL/i)
  assert.match(migration, /ADD placement_mode VARCHAR\(10\) NULL/i)
  assert.doesNotMatch(migration, /UPDATE\s+dbo\.SeriesSlot/i)
})

test('editor assigns mode at creation and preserves it through payload and storage', () => {
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')

  assert.match(grid, /minutesToTime\(endMinutes\), 'free'\)/)
  assert.match(grid, /pair\.startTime, pair\.endTime, 'pair'\)/)
  assert.match(editor, /existingSlot\?\.isSelected[\s\S]*normalizeSeriesPlacementMode\(existingSlot\.placementMode\)/)
  assert.match(editor, /targetSlot\.placementMode = placementDraft\.placementMode/)
  assert.match(editor, /placementMode: normalizeSeriesPlacementMode\(slot\.placementMode\)/)
  assert.match(editor, /weekTemplate,/)
})

test('server loads and conditionally writes placement mode without requiring the migration first', () => {
  const createActions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
  const editActions = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')

  assert.match(editActions, /COL_LENGTH\(N'\$\{MSU_SCHED\}\.SeriesSlot', N'placement_mode'\)/)
  assert.match(editActions, /placementMode: normalizeSeriesPlacementMode\(slotRow\?\.placement_mode\)/)
  assert.match(createActions, /input\('placement_mode', sql\.VarChar\(10\)/)
  assert.match(createActions, /COL_LENGTH\(N'msu_sched\.dbo\.SeriesSlot', N'placement_mode'\) IS NOT NULL/)
  assert.match(createActions, /SET placement_mode = @placement_mode/)
  assert.match(createActions, /SET @columns \+= N', placement_mode'/)
})
