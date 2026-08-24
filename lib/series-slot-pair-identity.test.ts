import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { resolveScheduleParaNumForPlacement, resolveSeriesSlotPairIdentity } from './series-slot-pair-identity'

test('free SeriesSlot has no canonical pair even with a technical slot', () => {
  assert.deepEqual(
    resolveSeriesSlotPairIdentity({ placementMode: 'free', paraNumId: 1, technicalSlot: 0 }),
    { paraNumId: null, paraNum: null }
  )
})

test('pair SeriesSlot keeps its canonical pair', () => {
  assert.deepEqual(
    resolveSeriesSlotPairIdentity({ placementMode: 'pair', paraNumId: 40, canonicalPairNumber: 4, technicalSlot: 1 }),
    { paraNumId: 40, paraNum: 4 }
  )
})

test('pair SeriesSlot rejects a missing canonical pair id', () => {
  assert.throws(
    () => resolveSeriesSlotPairIdentity({ placementMode: 'pair', paraNumId: null, technicalSlot: 2 }),
    /идентификатор канонической пары/
  )
})

test('legacy SeriesSlot keeps the technical pair fallback', () => {
  assert.deepEqual(
    resolveSeriesSlotPairIdentity({ placementMode: null, paraNumId: null, technicalSlot: 2 }),
    { paraNumId: 3, paraNum: 3 }
  )
})

test('Schedule paraNum follows pair free and legacy placement semantics', () => {
  assert.equal(resolveScheduleParaNumForPlacement({ placementMode: 'free', technicalSlot: 2 }), null)
  assert.equal(resolveScheduleParaNumForPlacement({ placementMode: 'pair', technicalSlot: 2 }), 3)
  assert.equal(resolveScheduleParaNumForPlacement({ placementMode: 'pair', canonicalPairNumber: 5, technicalSlot: 2 }), 5)
  assert.equal(resolveScheduleParaNumForPlacement({ placementMode: null, technicalSlot: 2 }), 3)
  assert.equal(resolveScheduleParaNumForPlacement({ placementMode: null, technicalSlot: null }), 1)
})

test('nullable pair migration is idempotent and does not rewrite rows', () => {
  const migration = readFileSync('sql/make_series_slot_para_nullable.sql', 'utf8')

  assert.match(migration, /COLUMNPROPERTY\(OBJECT_ID\(N'dbo\.SeriesSlot'\), N'paraNum_id', 'AllowsNull'\) = 0/i)
  assert.match(migration, /ALTER TABLE dbo\.SeriesSlot ALTER COLUMN paraNum_id INT NULL/i)
  assert.match(migration, /ALTER TABLE dbo\.SeriesSlot ALTER COLUMN para_num INT NULL/i)
  assert.match(migration, /ALTER TABLE dbo\.Schedule ALTER COLUMN paraNum INT NULL/i)
  assert.match(migration, /DROP INDEX IX_Schedule_time ON dbo\.Schedule/i)
  assert.match(migration, /CREATE NONCLUSTERED INDEX IX_Schedule_time/i)
  assert.match(migration, /DROP INDEX IX_Schedule_room_time ON dbo\.Schedule/i)
  assert.match(migration, /CREATE NONCLUSTERED INDEX IX_Schedule_room_time/i)
  assert.doesNotMatch(migration, /UPDATE\s+dbo\.SeriesSlot/i)
})

test('editor preserves explicit pair anchors while the server keeps legacy placement compatibility', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const actions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')

  assert.match(editor, /paraNumId: placement\.paraNumId,/)
  assert.match(editor, /paraNum: placement\.paraNum,/)
  assert.doesNotMatch(editor, /paraNumId: normalizeSeriesPlacementMode\(placement\.placementMode\) === 'free'/)
  assert.match(actions, /paraNumId: slot\.paraNumId,[\s\S]*?number: slot\.number/)
  assert.match(actions, /resolveSeriesSlotPairIdentity\(\{[\s\S]*?placementMode,[\s\S]*?technicalSlot: slot\.slot/)
  assert.match(actions, /input\('paraNum_id', sql\.Int, pairIdentity\.paraNumId\)/)
  assert.match(actions, /input\('para_num', sql\.Int, pairIdentity\.paraNum\)/)
})

test('both series save paths serialize nullable Schedule paraNum', () => {
  const createActions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
  const editActions = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')

  assert.match(createActions, /resolveScheduleParaNumForPlacement\(\{[\s\S]*?placementMode: matchedSlot\?\.placementMode/)
  assert.match(editActions, /resolveScheduleParaNumForPlacement\(\{[\s\S]*?placementMode: matchedSlot\?\.placementMode/)
  assert.match(editActions, /paraNum="\$\{lesson\.paraNum \?\? ''\}"/)
  assert.match(editActions, /paraNum INT NULL/)
  assert.match(editActions, /CONVERT\(INT, NULLIF\(payload\.node\.value\('\(@paraNum\)\[1\]'/)
})

test('schedule board keeps free lessons visible outside pair rows', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')
  const types = readFileSync('app/schedule/board/types.ts', 'utf8')

  assert.doesNotMatch(actions, /!audienceId \|\| !pairNumber \|\| !Number\.isFinite\(dayOfWeek\)/)
  assert.match(types, /export type ScheduleBoardEvent = \{[\s\S]*?pairNumber: number \| null/)
  assert.match(grid, /Свободное время — занятия без привязки к паре/)
  assert.match(grid, /events\.filter\(\(event\) => event\.pairNumber == null\)/)
})
