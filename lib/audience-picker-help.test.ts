import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const pickerSource = readFileSync('components/modals/AudiencePicker.tsx', 'utf8')
const navigationSource = readFileSync('lib/helpNavigation.ts', 'utf8')
const loaderSource = readFileSync('lib/helpDocumentLoader.ts', 'utf8')
const helpSource = readFileSync('docs/user-guide/audience-picker.md', 'utf8')

test('диалог выбора состава открывает собственную зарегистрированную справку', () => {
  assert.match(pickerSource, /title="Справка по выбору состава слушателей"/)
  assert.match(pickerSource, /slug="audience-picker"/)
  assert.match(navigationSource, /id: 'audience-picker'[\s\S]*?apiSlug: 'audience-picker'/)
  assert.match(loaderSource, /fetch_series_audience_compatibility\.sql/)
})

test('справка выбора состава описывает пустые группы, потоки и серверную проверку', () => {
  assert.match(helpSource, /Пустая плановая группа/)
  assert.match(helpSource, /Поток из пустых групп/)
  assert.match(helpSource, /поток без групп/i)
  assert.match(helpSource, /AudiencePlan/)
  assert.match(helpSource, /AudienceSubplan/)
  assert.match(helpSource, /FETCH_SERIES_AUDIENCE_COMPATIBILITY_SQL/)
})
