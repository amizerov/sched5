import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const pickerSource = readFileSync('components/modals/LessonPicker.tsx', 'utf8')
const navigationSource = readFileSync('lib/helpNavigation.ts', 'utf8')
const helpSource = readFileSync('docs/user-guide/lesson-editor.md', 'utf8')

test('редактор занятия открывает зарегистрированную справку из заголовка', () => {
  assert.match(pickerSource, /aria-label="Открыть справку по редактору занятия"/)
  assert.match(pickerSource, /slug="lesson-editor"/)
  assert.match(navigationSource, /id: 'lesson-editor'[\s\S]*?apiSlug: 'lesson-editor'/)
})

test('справка редактора занятия разделяет руководство и техническую информацию', () => {
  assert.match(helpSource, /^## Руководство пользователя$/m)
  assert.match(helpSource, /^## Техническая информация$/m)
  assert.match(helpSource, /sql\/check_schedule_placement\.sql/)
  assert.match(helpSource, /DECLARE @schedule_id INT/)
  assert.match(helpSource, /manual_override_mask/)
})
