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
  assert.doesNotMatch(editor, /handleInputChange\('course'/)
})

test('загрузка существующей серии восстанавливает отсутствующую серверную идентичность контекста', () => {
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(editor, /if \(isReturningToPlanFlow\) \{[\s\S]*?timetableId: prev\.timetableId \?\? data\.series\.timetableId \?\? null/)
  assert.match(editor, /educPlanId: prev\.educPlanId \?\? data\.series\.educPlanId \?\? null/)
  assert.doesNotMatch(editor, /subPlanId: prev\.subPlanId \?\? data\.series\.contextSubPlanId/)
})

test('загрузка названия привязанного плана использует допустимый SQL-псевдоним', () => {
  const actions = read('app/schedule/series/[id]/actions.ts')

  assert.match(actions, /educ_plan\.Name_Plan AS educ_plan_name/i)
  assert.match(actions, /LEFT JOIN dbo\.Educ_Plan AS educ_plan\s+ON educ_plan\.NFirm = link\.nfirm AND educ_plan\.PrK_Plan = link\.educ_plan_id/i)
})

test('при переходе из шахматки учебные поля берутся из серии, а фильтры остаются в навигационном контексте', () => {
  const details = read('app/schedule/board/components/ScheduleBoardLessonDetails.tsx')
  const unassigned = read('app/schedule/board/components/ScheduleBoardUnassignedPanel.tsx')
  const page = read('app/schedule/series/[id]/page.tsx')
  const editor = read('app/schedule/series/components/seriesEditor.tsx')

  assert.match(details, /event\.seriesId\}\?from=board/)
  assert.match(unassigned, /item\.seriesId\}\?from=board/)
  assert.match(page, /query\.from === 'board' \|\| query\.from === 'plan-flow'/)
  assert.match(editor, /origin === 'board' \? '\/schedule\/board' : '\/schedule\/series'/)
  assert.match(editor, /href=\{editorReturnHref\}/)
  assert.match(editor, /origin === 'plan-flow' && !editContext && navigationCtx\.planFlow\.seriesId === Number\(editSeriesId\)/)
  assert.match(editor, /isReturningToPlanFlow = planFlowRequested && data\.series\.timetableId != null && data\.series\.timetableId === navigationCtx\.timetableId/)
  assert.match(editor, /setEditContext\(\{[\s\S]*?educPlanName: data\.series\.educPlanName[\s\S]*?subPlanId: data\.series\.contextSubPlanId[\s\S]*?formEducName: data\.series\.formEducName[\s\S]*?kurs: data\.series\.kursNumber/)
  assert.match(editor, /\['Уровень', seriesCtx\.educationLevelName/)
  const actions = read('app/schedule/series/[id]/actions.ts')
  assert.doesNotMatch(actions, /subplan_id = COALESCE\(@subplan_id/)
})
