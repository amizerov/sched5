import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('дубликат состава возвращается как типизированный результат без продолжения сохранения', () => {
  const source = readFileSync('lib/audiences.ts', 'utf8')
  const duplicateBranch = source.slice(
    source.indexOf('if (duplicate) {'),
    source.indexOf('const insertResult', source.indexOf('if (duplicate) {'))
  )

  assert.match(duplicateBranch, /await transaction\.rollback\(\)/)
  assert.match(duplicateBranch, /code: 'AUDIENCE_DUPLICATE'/)
  assert.match(duplicateBranch, /existingAudienceId/)
  assert.match(duplicateBranch, /existingMemberCount/)
  assert.doesNotMatch(duplicateBranch, /throw new Error/)
})

test('server action и редактор обрабатывают результат дубликата локально', () => {
  const action = readFileSync('app/schedule/audiences/actions.ts', 'utf8')
  const editor = readFileSync('app/schedule/audiences/components/AudienceManager.tsx', 'utf8')

  assert.match(action, /Promise<AudienceSaveResult>/)
  assert.match(action, /return saveAudienceResult\(input\)/)
  assert.match(editor, /if \(!result\.ok\)/)
  assert.match(editor, /setDuplicateWarning\(result\)/)
  assert.match(editor, /Открыть существующий состав/)
  assert.match(editor, /openAudience\(duplicateWarning\.existingAudienceId\)/)
})
