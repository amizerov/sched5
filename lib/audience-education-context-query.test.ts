import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync('sql/validate_audience_education_context.sql', 'utf8')

test('проверка уровня и формы состава хранится в самостоятельном SSMS SQL-файле', () => {
  assert.match(source, /DECLARE\s+@audience_id\s+INT\s*=\s*146;/i)
  assert.doesNotMatch(source, /\bAS\s+plan\b/i)
  assert.match(source, /MIN\(mappedLevel\.education_level_id\)/)
  assert.match(source, /MAX\(mappedLevel\.education_level_id\)/)
  assert.match(source, /WHERE\s+planLink\.audience_id\s*=\s*@audience_id/i)
})
