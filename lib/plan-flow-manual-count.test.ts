import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const runtimeSql = readFileSync('sql/fetch_plan_flow_runtime.sql', 'utf8')
const coverageSql = readFileSync('sql/fetch_plan_flow_coverage.sql', 'utf8')
const coverageSource = readFileSync('lib/loadCoverage.ts', 'utf8')

test('рабочий план использует ручную численность пустого состава в итогах серии', () => {
  assert.match(runtimeSql, /INTO #AudienceEffectiveCounts/)
  assert.match(runtimeSql, /WHEN ISNULL\(memberCounts\.member_count, 0\) > 0 THEN memberCounts\.member_count/)
  assert.match(runtimeSql, /WHEN ISNULL\(audience\.expected_count, 0\) > 0 THEN audience\.expected_count/)
  assert.match(runtimeSql, /SUM\(effectiveCounts\.effective_member_count\) AS student_count/)
  assert.match(runtimeSql, /ISNULL\(effectiveCounts\.effective_member_count, 0\) AS member_count/)
})

test('покрытие плановой нагрузки включает ручную численность без двойного учёта', () => {
  assert.match(coverageSql, /INTO #CoverageAudienceCounts/)
  assert.match(coverageSql, /effective_member_count/)
  assert.match(
    coverageSql,
    /SELECT\s+coverageLink\.link_id,\s+coverageLink\.audience_id,\s+coverageLink\.comp_term_id/
  )
  assert.match(coverageSource, /manualStudentCount\?: number/)
  assert.match(coverageSource, /manualCoveredStudentHours \+= manualStudentCount \* actualHours/)
})

test('пустой поток наследует ожидаемую численность дочерних учебных групп', () => {
  for (const source of [runtimeSql, coverageSql]) {
    assert.match(source, /SUM\(ISNULL\(childAudience\.expected_count, 0\)\) AS expected_count/)
    assert.match(source, /childAudience\.AudienceType = N'group'/)
    assert.match(source, /WHEN ISNULL\(childExpected\.expected_count, 0\) > 0 THEN childExpected\.expected_count/)
  }
})
