import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const read = (relativePath: string) =>
  readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('редактор расписания загружает и отправляет row_version', () => {
  const actions = read('app/schedule/timetable/actions.ts')
  const editor = read('app/schedule/timetable/[id]/TimetableEditor.tsx')

  assert.match(actions, /t\.row_version/)
  assert.match(actions, /AND row_version = @expected_row_version/)
  assert.match(actions, /OUTPUT INSERTED\.row_version INTO @updated\(row_version\)/)
  assert.match(editor, /expectedRowVersion/)
  assert.match(editor, /setExpectedRowVersion\(res\.rowVersion\)/)
})

test('редактор серии защищает Series и полный снимок Schedule', () => {
  const actions = read('app/schedule/series/[id]/actions.ts')
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(actions, /s\.row_version\s+AS series_row_version/)
  assert.match(actions, /sc\.row_version/)
  assert.match(actions, /AND row_version = @expected_row_version/)
  assert.match(actions, /DECLARE @ExpectedVersions TABLE/)
  assert.match(actions, /ROW_VERSION_CONFLICT:ScheduleCollection/)
  assert.match(actions, /ROW_VERSION_CONFLICT:ScheduleSnapshot/)
  assert.match(editor, /expectedLessonVersions/)
  assert.match(editor, /rowVersion: seriesRowVersion/)
})

test('конфликт версии возвращается структурированно и открывает общий диалог', () => {
  const timetableActions = read('app/schedule/timetable/actions.ts')
  const seriesActions = read('app/schedule/series/[id]/actions.ts')
  const timetableEditor = read('app/schedule/timetable/[id]/TimetableEditor.tsx')
  const seriesEditor = read('app/schedule/series/components/seriesEditor.tsx')
  const conflictDialog = read('components/ConcurrencyConflictDialog.tsx')

  assert.match(timetableActions, /parseRowVersionFailure\(error\)/)
  assert.match(seriesActions, /parseRowVersionFailure\(error\)/)
  assert.match(timetableActions, /code: ROW_VERSION_CONFLICT/)
  assert.match(seriesActions, /code: ROW_VERSION_CONFLICT/)

  assert.match(timetableEditor, /<ConcurrencyConflictDialog/)
  assert.match(seriesEditor, /<ConcurrencyConflictDialog/)
  assert.match(seriesEditor, /return 'conflict'/)
  assert.match(seriesEditor, /saved === 'failed'/)
  assert.match(conflictDialog, /Загрузить актуальные/)
  assert.match(conflictDialog, /Остаться на странице/)
})
