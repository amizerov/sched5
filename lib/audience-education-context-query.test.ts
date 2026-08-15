import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildDerivedAudienceEducationContext, type AudienceEducationContextRow } from './audience-education-context'

function row(overrides: Partial<AudienceEducationContextRow> = {}): AudienceEducationContextRow {
  return {
    source_type: 'group',
    source_id: 10,
    audience_id: 146,
    nfirm: 5,
    plan_id: 866,
    plan_name: 'МС_ФУНДАМЕНТАЛЬНАЯ И ПРИКЛАДНАЯ БИОЛОГИЯ',
    subplan_id: 3252,
    subplan_name: 'мс_фунд и прикл биология',
    education_form_id: 1,
    education_form_name: 'Очная',
    education_level_id: 2,
    education_level_name: 'Специалитет',
    ...overrides
  }
}

test('однозначный контекст состава попадает в кэш', () => {
  const context = buildDerivedAudienceEducationContext([
    row({ source_id: 1 }),
    row({ source_id: 2 })
  ])

  assert.equal(context.formStatus, 'single')
  assert.equal(context.levelStatus, 'single')
  assert.equal(context.educationFormId, 1)
  assert.equal(context.educationLevelId, 2)
  assert.deepEqual(context.warnings, [])
})

test('основной подплан сохраняет признак Sub_Plan_Num = 0 для интерфейса', () => {
  const context = buildDerivedAudienceEducationContext([
    row({
      source_type: 'plan',
      source_id: 866,
      subplan_id: 1794,
      subplan_name: 'Основной подплан',
      subplan_num: 0
    })
  ])

  assert.equal(context.plans[0]?.subplanId, 1794)
  assert.equal(context.plans[0]?.subplanNumber, 0)
})

test('смешанная форма обучения не записывается одним ложным значением', () => {
  const context = buildDerivedAudienceEducationContext([
    row({ source_id: 1, education_form_id: 1, education_form_name: 'Очная' }),
    row({ source_id: 2, education_form_id: 2, education_form_name: 'Очно-заочная' })
  ])

  assert.equal(context.formStatus, 'mixed')
  assert.equal(context.educationFormId, null)
  assert.equal(context.levelStatus, 'single')
  assert.equal(context.educationLevelId, 2)
  assert.match(context.warnings.join('\n'), /Состав смешанный/)
})

test('неопределённый контекст не заполняет кэш', () => {
  const context = buildDerivedAudienceEducationContext([])

  assert.equal(context.formStatus, 'unknown')
  assert.equal(context.levelStatus, 'unknown')
  assert.equal(context.educationFormId, null)
  assert.equal(context.educationLevelId, null)
  assert.match(context.warnings.join('\n'), /Не удалось определить учебный контекст/)
})

test('несколько подпланов одного распознанного плана дают уровень этого плана', () => {
  const context = buildDerivedAudienceEducationContext([
    row({
      source_type: 'plan',
      source_id: 866,
      subplan_id: 100,
      subplan_name: 'Основной подплан',
      education_level_id: 1,
      education_level_name: 'Специалитет'
    }),
    row({
      source_type: 'subplan',
      source_id: 201,
      subplan_id: 201,
      subplan_name: 'Дополнительный подплан 1',
      education_level_id: 1,
      education_level_name: 'Специалитет'
    }),
    row({
      source_type: 'subplan',
      source_id: 202,
      subplan_id: 202,
      subplan_name: 'Дополнительный подплан 2',
      education_level_id: 1,
      education_level_name: 'Специалитет'
    })
  ])

  assert.equal(context.formStatus, 'single')
  assert.equal(context.educationFormId, 1)
  assert.equal(context.levelStatus, 'single')
  assert.equal(context.educationLevelId, 1)
  assert.deepEqual(context.levels, [{ id: 1, name: 'Специалитет' }])
})

test('разные уровни разных учебных планов дают mixed', () => {
  const context = buildDerivedAudienceEducationContext([
    row({
      source_type: 'plan',
      source_id: 866,
      subplan_id: 100,
      subplan_name: 'Основной подплан',
      education_level_id: 2,
      education_level_name: 'Бакалавриат'
    }),
    row({
      source_type: 'subplan',
      source_id: 201,
      subplan_id: 201,
      subplan_name: 'Бакалаврский подплан',
      education_level_id: 2,
      education_level_name: 'Бакалавриат'
    }),
    row({
      source_type: 'subplan',
      source_id: 202,
      plan_id: 999,
      plan_name: 'Другой учебный план',
      subplan_id: 202,
      subplan_name: 'Магистерский подплан',
      education_level_id: 3,
      education_level_name: 'Магистратура'
    })
  ])

  assert.equal(context.levelStatus, 'mixed')
  assert.equal(context.educationLevelId, null)
  assert.deepEqual(context.levels.map((level) => level.name).sort((left, right) => left.localeCompare(right, 'ru')), [
    'Бакалавриат',
    'Магистратура'
  ])
})

test('SQL пересчёта кэша готов к ручному запуску в SSMS', () => {
  const source = readFileSync('sql/recalculate_audience_education_context.sql', 'utf8')

  assert.match(source, /DECLARE\s+@audience_id\s+INT\s*=\s*NULL/i)
  assert.match(source, /DECLARE\s+@apply_changes\s+BIT\s*=\s*0/i)
  assert.match(source, /education_form_id\s*=\s*result\.computed_education_form_id/i)
  assert.match(source, /education_level_id\s*=\s*result\.computed_education_level_id/i)
  assert.match(source, /LevelSourcePreference/i)
  assert.match(source, /source_type\s*=\s*N'subplan'/i)
  assert.match(source, /source_type\s*=\s*N'group'/i)
  assert.match(source, /educ_plan\.FK_Type\s+AS\s+plan_type_id/i)
  assert.match(source, /PlanLevelCandidates/i)
  assert.match(source, /ResolvedPlanLevels/i)
  assert.match(source, /raw_context\.plan_type_id\s*=\s*2\s+AND\s+specialty\.FK_Type_Spec\s*=\s*2\s+THEN\s+3/i)
  assert.match(source, /fallback_level\.code_1c\s*=\s*raw_context\.plan_type_id/i)
  assert.match(source, /OPTION\s*\(\s*MAXRECURSION\s+50\s*\)/i)
  assert.doesNotMatch(source, /level_by_code/i)
  assert.doesNotMatch(source, /level_by_id/i)
  assert.doesNotMatch(source, /\bTRY_CONVERT\b/i)
  assert.doesNotMatch(source, /\bAS\s+plan\b/i)
})

test('runtime SQL уточняет уровень плана через Sub_Plan_Spec и имеет fallback по Educ_Plan.FK_Type', () => {
  const source = readFileSync('lib/audiences.ts', 'utf8')

  assert.match(source, /educ_plan\.FK_Type\s+AS\s+plan_type_id/i)
  assert.match(source, /PlanLevelCandidates/i)
  assert.match(source, /ResolvedPlanLevels/i)
  assert.match(source, /raw_context\.plan_type_id\s*=\s*2\s+AND\s+specialty\.FK_Type_Spec\s*=\s*2\s+THEN\s+3/i)
  assert.match(source, /fallback_level\.code_1c\s*=\s*raw_context\.plan_type_id/i)
  assert.doesNotMatch(source, /level_by_code/i)
  assert.doesNotMatch(source, /level_by_id/i)
  assert.doesNotMatch(source, /code_1c\s*=\s*type_spec/i)
})

test('редактор не затирает найденные планы при наложении канонических формы и уровня', () => {
  const source = readFileSync('app/schedule/audiences/components/AudienceManager.tsx', 'utf8')
  const start = source.indexOf('const canonicalEducationContext')
  const end = source.indexOf('\n  const partOptions', start)
  const canonicalContextSource = source.slice(start, end)

  assert.notEqual(start, -1)
  assert.notEqual(end, -1)
  assert.match(canonicalContextSource, /const persistedContext = loadedDetail\?\.educationContext \?\? null/)
  assert.match(canonicalContextSource, /plans: persistedContext\?\.plans \?\? \[\]/)
  assert.match(canonicalContextSource, /warnings: persistedContext\?\.warnings \?\? \[\]/)
  assert.doesNotMatch(canonicalContextSource, /plans:\s*\[\]/)
})
