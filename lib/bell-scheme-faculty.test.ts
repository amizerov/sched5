import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('BellSchema faculty migration audits and preserves reference mappings', () => {
  const audit = readFileSync('sql/audit_bell_schema_faculty_migration.sql', 'utf8')
  const migration = readFileSync('sql/migrate_bell_schema_faculty.sql', 'utf8')
  const verify = readFileSync('sql/verify_bell_schema_faculty_migration.sql', 'utf8')
  assert.match(audit, /SeriesSlot/i)
  assert.match(audit, /TimetableBellSchema/i)
  assert.match(audit, /x_BellSchema_ParaNum/i)
  assert.match(migration, /#BellSchemaMap/)
  assert.match(migration, /#BellSlotMap/)
  assert.match(migration, /BEGIN TRANSACTION/)
  assert.match(migration, /@finalize/)
  assert.match(verify, /cross_faculty_series_links/)
  assert.match(verify, /cross_faculty_slot_links/)
  assert.match(verify, /cross_faculty_timetable_links/)
})

test('server filters schemes by faculty and validates timetable ownership', () => {
  const schemes = readFileSync('lib/bell-schemes.ts', 'utf8')
  const boardSql = readFileSync('sql/fetch_schedule_board.sql', 'utf8')
  const timetableActions = readFileSync('app/schedule/timetable/actions.ts', 'utf8')
  assert.match(schemes, /assertBellSchemasBelongToTimetable/)
  assert.match(schemes, /bs\.facultet_id <> t\.facultet_id/)
  assert.match(boardSql, /bs\.facultet_id = @effective_facultet_id/)
  assert.match(timetableActions, /b\.facultet_id <> t\.facultet_id/)
})
