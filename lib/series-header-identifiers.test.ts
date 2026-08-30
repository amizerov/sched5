import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const editorSource = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')

test('series editor header shows canonical NewStud plan and subject ids', () => {
  assert.match(editorSource, /formData\.educPlanId \?\? seriesCtx\.educPlanId/)
  assert.match(editorSource, /formData\.subjectId \?\? seriesCtx\.subjectId/)
  assert.match(editorSource, /Учебный план:[\s\S]*?ID NewStud: \{displayedHeaderEducPlanId\}/)
  assert.match(editorSource, /Предмет:[\s\S]*?ID NewStud: \{displayedHeaderSubjectId\}/)
})
