import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sidebar = readFileSync('components/AppSidebar.tsx', 'utf8')
const selector = readFileSync('components/BellScheme.tsx', 'utf8')
const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
const actions = readFileSync('app/settings/bell-schemes/actions.ts', 'utf8')
const settingsClient = readFileSync('app/settings/bell-schemes/BellSchemesClient.tsx', 'utf8')
const fetchSql = readFileSync('sql/fetch_bell_schemes.sql', 'utf8')
const saveSql = readFileSync('sql/save_bell_scheme.sql', 'utf8')
const deleteSql = readFileSync('sql/delete_bell_scheme.sql', 'utf8')

test('bell schemes are available from settings and loaded by the series editor', () => {
  assert.match(sidebar, /href: '\/settings\/bell-schemes'/)
  assert.match(selector, /schedules\.map/)
  assert.match(editor, /getBellSchedules\(\{ timetableId \}\)/)
  assert.match(editor, /schedules=\{bellSchedules\}/)
})

test('bell scheme mutations require rule management permission and protect used schemes', () => {
  assert.match(actions, /permission: 'rules\.manage'/)
  assert.match(deleteSql, /@bell_schema_id = 1/)
  assert.match(deleteSql, /dbo\.SeriesSlot/)
  assert.match(deleteSql, /dbo\.Series/)
  assert.match(settingsClient, /title="Удалить схему звонков\?"/)
  assert.doesNotMatch(settingsClient, /window\.confirm/)
})

test('bell scheme SQL stays compatible with the database compatibility level', () => {
  for (const source of [fetchSql, saveSql, deleteSql]) {
    assert.doesNotMatch(source, /OPENJSON|ISJSON|TRY_CONVERT/i)
    assert.match(source, /DECLARE @/)
  }
  assert.match(saveSql, /\.nodes\('\/slots\/slot'\)/)
  assert.match(saveSql, /BEGIN TRANSACTION/)
})
