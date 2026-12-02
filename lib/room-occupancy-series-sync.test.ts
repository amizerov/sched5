import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const root = process.cwd()
const actions = readFileSync(path.join(root, 'app/schedule/series/[id]/room-occupancy-actions.ts'), 'utf8')
const migration = readFileSync(path.join(root, 'sql/update_room_occupancy_series_sync.sql'), 'utf8')
const editor = readFileSync(path.join(root, 'app/schedule/series/components/seriesEditor.tsx'), 'utf8')
const seriesActions = readFileSync(path.join(root, 'app/schedule/series/[id]/actions.ts'), 'utf8')

test('series occupancy sync is explicit and scoped to series plus pool', () => {
  assert.match(editor, /Синх\. с АФ/)
  assert.match(editor, /aria-label="Другие действия"/)
  assert.match(editor, /role="menuitem"/)
  assert.match(actions, /source_series_id = @series_id AND load_pool_id = @load_pool_id/)
  assert.match(actions, /schedule_item\.series_id = @series_id/)
  assert.doesNotMatch(actions, /Outbox|setInterval|cron/i)
})

test('repeat sync replaces only the linked load in one serializable transaction', () => {
  assert.match(actions, /ISOLATION_LEVEL\.SERIALIZABLE/)
  assert.match(actions, /WITH \(UPDLOCK, HOLDLOCK\)/)
  assert.match(actions, /DELETE FROM dbo\.Lessons WHERE load_id = @load_id/)
  assert.match(migration, /CREATE UNIQUE INDEX UX_Loads_SourceSeries_Pool/)
  assert.match(migration, /WHERE source_series_id IS NOT NULL/)
})

test('actual occurrences retain exact week and cancelled lessons are excluded', () => {
  assert.match(actions, /ISNULL\(schedule_item\.is_cancelled, 0\) = 0/)
  assert.match(actions, /week_parity, start_week, end_week/)
  assert.match(actions, /0, @week, @week/)
})

test('an empty active series clears its previous projection', () => {
  assert.match(actions, /if \(!occurrences\.length\)/)
  assert.match(actions, /loadActivePeriodPool\(context, loadPoolId\)/)
  assert.match(actions, /deleteSeriesProjection\(seriesId, loadPoolId\)/)
})

test('source series cannot be deleted while occupancy projections remain', () => {
  assert.match(seriesActions, /COL_LENGTH\(N'dbo\.Loads', N'source_series_id'\)/)
  assert.match(seriesActions, /SELECT TOP \(1\) load_pool_id FROM dbo\.Loads WHERE source_series_id = @series_id/)
})

test('migration can be executed repeatedly after successful installation', () => {
  assert.match(migration, /IF COL_LENGTH\(N'dbo\.Loads', N'source_series_id'\) IS NULL/)
  assert.match(migration, /IF NOT EXISTS \([\s\S]*FROM sys\.indexes/)
  assert.match(migration, /EXEC sys\.sp_executesql N'[\s\S]*CREATE UNIQUE INDEX UX_Loads_SourceSeries_Pool/)
})
