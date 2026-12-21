import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  resolveDraftLevelFromPlanResolution,
  resolveEducationLevelFromEvidence,
  resolveSeriesLevelFromPlanResolutions,
  type EducationLevelResolution
} from './education-level-resolution'

function plan(planTypeId: number, ...specTypeIds: number[]): EducationLevelResolution {
  return resolveEducationLevelFromEvidence({
    planFound: true,
    mainSubPlanFound: true,
    combinations: specTypeIds.map((specTypeId) => ({ planTypeId, specTypeId }))
  })
}

test('A-E: canonical combinations resolve to Specialist, Bachelor and Master', () => {
  assert.deepEqual([plan(1, 1), plan(3, 1)].map((item) => item.educationLevelId), [1, 1])
  assert.deepEqual([plan(1, 2), plan(3, 2)].map((item) => item.educationLevelId), [2, 2])
  assert.equal(plan(2, 2).educationLevelId, 3)
})

test('F: unsupported combination is unresolved', () => {
  assert.equal(plan(1, 9).status, 'unresolved')
})

test('G: one EducPlan with multiple distinct levels is ambiguous', () => {
  const resolution = resolveEducationLevelFromEvidence({
    planFound: true,
    mainSubPlanFound: true,
    combinations: [
      { planTypeId: 1, specTypeId: 1 },
      { planTypeId: 1, specTypeId: 2 }
    ]
  })
  assert.equal(resolution.status, 'ambiguous')
  if (resolution.status === 'ambiguous') assert.deepEqual(resolution.candidateLevelIds, [1, 2])
})

test('H-I: Series resolves equal PlanLoads and rejects mixed levels', () => {
  const equal = resolveSeriesLevelFromPlanResolutions({
    seriesFound: true,
    planLoadResolutions: [plan(1, 2), plan(3, 2)]
  })
  assert.equal(equal.status, 'resolved')
  assert.equal(equal.educationLevelId, 2)

  const mixed = resolveSeriesLevelFromPlanResolutions({
    seriesFound: true,
    planLoadResolutions: [plan(1, 1), plan(1, 2)]
  })
  assert.equal(mixed.status, 'ambiguous')
})

test('J: partial PlanLoad resolution never becomes silently resolved', () => {
  const partial = resolveSeriesLevelFromPlanResolutions({
    seriesFound: true,
    planLoadResolutions: [plan(1, 2), plan(1, 9)]
  })
  assert.deepEqual(partial, {
    status: 'unresolved',
    educationLevelId: null,
    educationLevelName: null,
    reason: 'partial_level_resolution'
  })
})

test('K-L: Series.educplan fallback is used only when PlanLoad is absent', () => {
  const fallback = resolveSeriesLevelFromPlanResolutions({
    seriesFound: true,
    planLoadResolutions: [],
    fallbackResolution: plan(2, 2)
  })
  assert.equal(fallback.status, 'resolved')
  assert.equal(fallback.educationLevelId, 3)

  const missing = resolveSeriesLevelFromPlanResolutions({
    seriesFound: true,
    planLoadResolutions: []
  })
  assert.equal(missing.status, 'unresolved')
})

test('M-N: server resolver path does not read Series.type_business_id or browser context', () => {
  const server = readFileSync('lib/education-level-server.ts', 'utf8')
  const seriesSql = readFileSync('sql/resolve_education_level_for_series.sql', 'utf8')
  assert.doesNotMatch(server, /typeBusinessId|SeriesContext|sessionStorage|localStorage/)
  assert.doesNotMatch(seriesSql, /type_business_id/i)
  assert.match(seriesSql, /plan_load\.nfirm AS plan_load_nfirm/)
  assert.match(server, /resolveEducPlanLevel\(id, nfirm, database, names\)/)
  assert.match(readFileSync('sql/resolve_education_level_for_educ_plan.sql', 'utf8'), /ep\.NFirm = @faculty_nfirm/)
})

test('O: draft reports mismatch against the canonical plan level', () => {
  const draft = resolveDraftLevelFromPlanResolution(plan(1, 2), 1)
  assert.equal(draft.status, 'mismatch')
  if (draft.status === 'mismatch') {
    assert.equal(draft.educationLevelId, 2)
    assert.equal(draft.providedEducationLevelId, 1)
  }
})
