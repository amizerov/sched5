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

test('SQL пересчёта кэша готов к ручному запуску в SSMS', () => {
  const source = readFileSync('sql/recalculate_audience_education_context.sql', 'utf8')

  assert.match(source, /DECLARE\s+@audience_id\s+INT\s*=\s*NULL/i)
  assert.match(source, /DECLARE\s+@apply_changes\s+BIT\s*=\s*0/i)
  assert.match(source, /education_form_id\s*=\s*result\.computed_education_form_id/i)
  assert.match(source, /education_level_id\s*=\s*result\.computed_education_level_id/i)
  assert.match(source, /OPTION\s*\(\s*MAXRECURSION\s+50\s*\)/i)
  assert.doesNotMatch(source, /\bTRY_CONVERT\b/i)
  assert.doesNotMatch(source, /\bAS\s+plan\b/i)
  assert.doesNotMatch(source, /\bMIN\s*\(/i)
  assert.doesNotMatch(source, /\bMAX\s*\(/i)
})
