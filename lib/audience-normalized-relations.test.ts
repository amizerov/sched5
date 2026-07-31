import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

function normalizedRelationsSource(): string {
  const source = readFileSync('lib/audiences.ts', 'utf8')
  const start = source.indexOf('async function replaceNormalizedAudienceRelations(')
  const end = source.indexOf('\nconst deriveAudienceEducationContextSql', start)
  assert.notEqual(start, -1, 'replaceNormalizedAudienceRelations must exist')
  assert.notEqual(end, -1, 'replaceNormalizedAudienceRelations boundary must exist')
  return source.slice(start, end)
}

test('штатная нормализация связей выполняется и при наличии предварительной structure', () => {
  const source = normalizedRelationsSource()

  assert.match(source, /await relationRequest\.query\(`/)
  assert.doesNotMatch(source, /if\s*\(\s*!structure\s*\)\s*await relationRequest\.query/)
  assert.match(source, /if\s*\(\s*structure\s*\)\s*\{/)
  assert.ok(
    source.indexOf('await relationRequest.query(`') < source.indexOf('if (structure) {'),
    'structure must supplement relations only after the baseline normalization'
  )
})

test('каждый AudiencePlan получает основной подплан, а подпланы групп добавляются отдельно', () => {
  const source = normalizedRelationsSource()

  assert.match(source, /INSERT INTO \$\{MSU_SCHED\}\.AudiencePlan/)
  assert.match(source, /mainSubplan\.FK_Plan\s*=\s*planLink\.plan_id/)
  assert.match(source, /mainSubplan\.Sub_Plan_Num\s*=\s*0/)
  assert.match(source, /existing\.subplan_id\s*=\s*mainSubplan\.PrK_Sub_Plan/)
  assert.match(source, /studentGroup\.FK_Sub_Plan/)
})
