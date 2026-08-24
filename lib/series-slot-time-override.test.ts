import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  normalizeSeriesSlotWriteTimeSemantics,
  resolveLoadedSeriesSlotTimeOverride
} from './series-slot-time-override'
import {
  comparableSeriesSlotSnapshots,
  enrichSeriesAuditTimeOverrides
} from './series-audit-time-override'

test('server normalizes anchorless time semantics independently of client flags', () => {
  assert.deepEqual(
    normalizeSeriesSlotWriteTimeSemantics({ paraNumId: null, paraNum: null, timeOverride: true }),
    { paraNumId: null, paraNum: null, timeOverride: null }
  )
  assert.deepEqual(
    normalizeSeriesSlotWriteTimeSemantics({ paraNumId: null, paraNum: null, timeOverride: false }),
    { paraNumId: null, paraNum: null, timeOverride: null }
  )
})

test('server preserves false true and null only for a complete pair anchor', () => {
  assert.deepEqual(
    normalizeSeriesSlotWriteTimeSemantics({ paraNumId: 33, paraNum: 3, timeOverride: false }),
    { paraNumId: 33, paraNum: 3, timeOverride: false }
  )
  assert.deepEqual(
    normalizeSeriesSlotWriteTimeSemantics({ paraNumId: 33, paraNum: 3, timeOverride: true }),
    { paraNumId: 33, paraNum: 3, timeOverride: true }
  )
  assert.deepEqual(
    normalizeSeriesSlotWriteTimeSemantics({ paraNumId: 33, paraNum: 3, timeOverride: null }),
    { paraNumId: 33, paraNum: 3, timeOverride: null }
  )
})

test('new writes reject a partial pair anchor without legacy reconstruction', () => {
  assert.throws(
    () => normalizeSeriesSlotWriteTimeSemantics({ paraNumId: 33, paraNum: null, timeOverride: false }),
    /одновременно paraNumId и paraNum/
  )
  assert.throws(
    () => normalizeSeriesSlotWriteTimeSemantics({ paraNumId: null, paraNum: 3, timeOverride: false }),
    /одновременно paraNumId и paraNum/
  )
})

test('persisted null wins after migration while an old database may infer compatibility', () => {
  assert.equal(resolveLoadedSeriesSlotTimeOverride({
    columnAvailable: false,
    persistedValue: null,
    inferredValue: false
  }), false)
  assert.equal(resolveLoadedSeriesSlotTimeOverride({
    columnAvailable: true,
    persistedValue: null,
    inferredValue: false
  }), null)
  assert.equal(resolveLoadedSeriesSlotTimeOverride({
    columnAvailable: true,
    persistedValue: null,
    inferredValue: true
  }), null)
})

test('persisted boolean values round-trip without inference', () => {
  assert.equal(resolveLoadedSeriesSlotTimeOverride({ columnAvailable: true, persistedValue: false, inferredValue: true }), false)
  assert.equal(resolveLoadedSeriesSlotTimeOverride({ columnAvailable: true, persistedValue: true, inferredValue: false }), true)
})

test('time override migration is nullable idempotent and has no backfill or default', () => {
  const migration = readFileSync('sql/add_series_slot_time_override.sql', 'utf8')
  const setup = readFileSync('sql/create_series_template_tables.sql', 'utf8')

  assert.match(migration, /OBJECT_ID\(N'dbo\.SeriesSlot', N'U'\) IS NOT NULL/i)
  assert.match(migration, /COL_LENGTH\(N'dbo\.SeriesSlot', N'time_override'\) IS NULL/i)
  assert.match(migration, /ADD time_override BIT NULL/i)
  assert.match(migration, /TYPE_NAME\(c\.user_type_id\)[\s\S]*c\.is_nullable/i)
  assert.doesNotMatch(migration, /UPDATE\s+dbo\.SeriesSlot/i)
  assert.doesNotMatch(migration, /DEFAULT/i)
  assert.match(setup, /time_override BIT NULL/i)
})

test('series editor read and write paths preserve nullable time override capability', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const readActions = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')
  const writeActions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')

  assert.match(editor, /timeOverride: placement\.timeOverride/)
  assert.match(editor, /columnAvailable: templateSlot\.timeOverridePersisted === true/)
  assert.match(readActions, /COL_LENGTH\(N'\$\{MSU_SCHED\}\.SeriesSlot', N'time_override'\)/)
  assert.match(readActions, /timeOverridePersisted: hasTimeOverrideColumn/)
  assert.match(writeActions, /normalizeSeriesSlotWriteTimeSemantics\(\{/)
  assert.match(writeActions, /input\('time_override', sql\.Bit, timeSemantics\.timeOverride\)/)
  assert.match(writeActions, /COL_LENGTH\(N'msu_sched\.dbo\.SeriesSlot', N'time_override'\) IS NOT NULL/)
  assert.match(writeActions, /SET time_override = @time_override/)
  assert.match(writeActions, /SET @columns \+= N', time_override'/)
})

test('normative placement producers explicitly write false', () => {
  const boardSql = readFileSync('sql/place_schedule_board_unplaced_series.sql', 'utf8')
  const boardActions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const autoscheduler = readFileSync('lib/autosched/v1.ts', 'utf8')

  assert.match(boardSql, /SET time_override = 0/)
  assert.match(boardActions, /SET time_override = 0/)
  assert.match(autoscheduler, /paraNum: candidate\.bellSlot\.pairNumber,[\s\S]*timeOverride: false/)
})

test('audit adds persisted values but ignores capability-only field appearance', () => {
  const source = JSON.stringify({ template_slots: [{ id: 10, start_time: '12:00' }] })
  assert.equal(enrichSeriesAuditTimeOverrides(source, false, []), source)

  const enriched = JSON.parse(enrichSeriesAuditTimeOverrides(source, true, [{ id: 10, timeOverride: null }]))
  assert.equal(enriched.template_slots[0].time_override, null)

  const [oldBefore, newAfter] = comparableSeriesSlotSnapshots(
    { id: 10, start_time: '12:00' },
    { id: 10, start_time: '12:00', time_override: false }
  )
  assert.deepEqual(oldBefore, newAfter)

  const [nullBefore, trueAfter] = comparableSeriesSlotSnapshots(
    { id: 10, time_override: null },
    { id: 10, time_override: true }
  )
  assert.notDeepEqual(nullBefore, trueAfter)
})

test('audit labels persisted time semantics for users', () => {
  const diff = readFileSync('lib/audit-diff.ts', 'utf8')
  assert.match(diff, /time_override: 'Индивидуальное время'/)
})
