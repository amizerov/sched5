import assert from 'node:assert/strict'
import test from 'node:test'
import { buildEducPlanCoverageExplanation } from './plan-flow-coverage-explanation'
import type { PlanFlowCoverageExplanation, PlanFlowsPageData } from './plan-flow-types'

function explanation(overrides: Partial<PlanFlowCoverageExplanation> = {}): PlanFlowCoverageExplanation {
  return {
    subjectName: 'Алгебра и геометрия',
    classTypeName: 'Лекция',
    subPlanId: 1903,
    subPlanName: 'Основной',
    course: 1,
    requiredHours: 72,
    lessonCount: 1,
    requiredGroupHours: 720,
    actualGroupHours: 648,
    coveredGroupHours: 648,
    missingGroupHours: 72,
    excessGroupHours: 0,
    coveragePercent: 90,
    targetGroupCount: 10,
    fullyCoveredGroupCount: 9,
    partiallyCoveredGroupCount: 0,
    uncoveredGroupCount: 1,
    indeterminateGroupCount: 0,
    completeness: 'complete',
    diagnostics: [],
    recommendations: [],
    groups: [],
    audiences: [],
    ...overrides
  }
}

test('plan explanation aggregates group-hours and keeps indeterminate loads visible', () => {
  const data = {
    educPlanId: 595,
    educPlanName: 'План 595',
    loads: [
      { isSchedulable: true, coverageExplanation: explanation() },
      { isSchedulable: true, coverageExplanation: explanation({
        subjectName: 'Безопасность жизнедеятельности',
        coveragePercent: null,
        completeness: 'incomplete',
        requiredGroupHours: 360,
        actualGroupHours: null,
        coveredGroupHours: null,
        missingGroupHours: null,
        indeterminateGroupCount: 10
      }) }
    ]
  } as unknown as PlanFlowsPageData

  const result = buildEducPlanCoverageExplanation(data)

  assert.equal(result.coveragePercent, 90)
  assert.equal(result.requiredGroupHours, 720)
  assert.equal(result.coveredGroupHours, 648)
  assert.equal(result.loadCount, 2)
  assert.equal(result.indeterminateLoadCount, 1)
  assert.match(result.recommendations.join(' '), /уточнения/)
})
