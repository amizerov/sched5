import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('timetable bell schemes migration defines M:N relation without day scopes or cascades', () => {
  const sql = readFileSync('sql/create_timetable_bell_schemas.sql', 'utf8')
  assert.match(sql, /PRIMARY KEY \(timetable_id, bell_schema_id\)/)
  assert.match(sql, /WHERE is_default = 1/)
  assert.doesNotMatch(sql, /day_of_week|course|education_form|education_level/i)
  assert.doesNotMatch(sql, /ON DELETE CASCADE/i)
})

test('series editor loads only timetable schemes and prefers configured default', () => {
  const actions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.match(actions, /FROM dbo\.TimetableBellSchema/)
  assert.match(actions, /WHERE timetable_id = @timetable_id/)
  assert.match(editor, /find\(\(scheme\) => scheme\.isDefault\)/)
})

test('switching visual scheme does not rewrite placements', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const modeChange = editor.slice(editor.indexOf('const handleGridModeChange'), editor.indexOf('const movePlacementOnTimeline'))
  assert.doesNotMatch(modeChange, /setPlacements/)
})

test('slot payload persists its classification scheme instead of current visual scheme', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const actions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
  assert.match(editor, /bellSchemaId: placement\.bellSchemaId/)
  assert.match(actions, /input\('bellSchema_id', sql\.Int, slot\.bellSchemaId \?\? null\)/)
})

test('plan-load conflict checks compare factual intervals instead of storage indexes', () => {
  for (const file of ['sql/fetch_compatible_series_candidates.sql', 'sql/attach_plan_load_to_series.sql']) {
    const source = readFileSync(file, 'utf8')
    assert.match(source, /candidate_slot\.start_time < other_slot\.end_time/)
    assert.match(source, /candidate_slot\.end_time > other_slot\.start_time/)
    assert.doesNotMatch(source, /candidate_slot\.slot_index = other_slot\.slot_index/)
  }
})
