import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const read = (relativePath: string) =>
  readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('редактор серии ждёт восстановления SeriesContext перед применением курса', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(editor, /isHydrated: isSeriesContextHydrated/)
  assert.match(editor, /if \(!isSeriesContextHydrated\) return/)
  assert.match(editor, /courseLabelFromContext\(seriesCtx\.kurs\)/)
})

test('сохранение серии получает курс только из SeriesContext', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(editor, /kursNumber: Number\(seriesCtx\.kurs\)/)
  assert.match(editor, /course: courseLabelFromContext\(seriesCtx\.kurs\) \?\? ''/)
  assert.doesNotMatch(editor, /kursNumber: Number\.parseInt\(formData\.course/)
  assert.doesNotMatch(editor, /kurs:\s*data\.series\.kursNumber/)
  assert.doesNotMatch(editor, /handleInputChange\('course'/)
})

test('загрузка существующей серии восстанавливает отсутствующую серверную идентичность контекста', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(editor, /if \(isReturningToPlanFlow\) \{[\s\S]*?timetableId: prev\.timetableId \?\? data\.series\.timetableId \?\? null/)
  assert.match(editor, /educPlanId: prev\.educPlanId \?\? data\.series\.educPlanId \?\? null/)
  assert.match(editor, /subPlanId: prev\.subPlanId \?\? data\.series\.subPlanId \?\? null/)
})
