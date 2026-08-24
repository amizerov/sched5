import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { EducationLevelResolution, SeriesEducationLevelResolution } from './education-level-resolution'
import {
  resolveDraftTimeScopeFromEvidence,
  resolveEducationFormFromPlans,
  resolveSeriesTimeScopeFromEvidence,
  selectSeriesEducationalPlanSet,
  type EducationFormResolution,
  type SeriesTimeScopeEvidence
} from './series-time-scope'

const resolvedLevel: SeriesEducationLevelResolution = {
  status: 'resolved', educationLevelId: 2, educationLevelName: 'Бакалавриат', source: 'series_plan_loads'
}
const resolvedPlanLevel: EducationLevelResolution = {
  status: 'resolved', educationLevelId: 2, educationLevelName: 'Бакалавриат', source: 'educ_plan_spec'
}
const resolvedForm: EducationFormResolution = { status: 'resolved', educationFormId: 1 }

function evidence(overrides: Partial<SeriesTimeScopeEvidence> = {}): SeriesTimeScopeEvidence {
  return {
    seriesFound: true,
    timetableId: 2204,
    timetableExists: true,
    educationalPlanSource: 'plan_load',
    educationLevel: resolvedLevel,
    educationForm: resolvedForm,
    operationalCourseNo: 1,
    derivedCourseNos: [1],
    ...overrides
  }
}

test('1: complete canonical Series scope is resolved', () => {
  const result = resolveSeriesTimeScopeFromEvidence(evidence())
  assert.equal(result.status, 'resolved')
  if (result.status === 'resolved') {
    assert.deepEqual(result.scope, { timetableId: 2204, educationLevelId: 2, courseNo: 1, educationFormId: 1 })
  }
})

test('2: missing timetable is unresolved', () => {
  assert.equal(resolveSeriesTimeScopeFromEvidence(evidence({ timetableId: null, timetableExists: false })).reason, 'missing_timetable')
})

test('3-4: ambiguous and unresolved education level stop exact scope', () => {
  const ambiguous = resolveSeriesTimeScopeFromEvidence(evidence({
    educationLevel: { status: 'ambiguous', educationLevelId: null, educationLevelName: null, candidateLevelIds: [1, 2], reason: 'mixed_education_levels' }
  }))
  assert.equal(ambiguous.status, 'ambiguous')
  const unresolved = resolveSeriesTimeScopeFromEvidence(evidence({
    educationLevel: { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_level_unresolved' }
  }))
  assert.equal(unresolved.status, 'unresolved')
})

test('5-7: forms require every plan to resolve to one DISTINCT form', () => {
  assert.deepEqual(resolveEducationFormFromPlans([
    { planFound: true, educationFormId: 1 }, { planFound: true, educationFormId: 1 }
  ]), resolvedForm)
  assert.equal(resolveEducationFormFromPlans([
    { planFound: true, educationFormId: 1 }, { planFound: true, educationFormId: 2 }
  ]).status, 'ambiguous')
  assert.deepEqual(resolveEducationFormFromPlans([
    { planFound: true, educationFormId: 1 }, { planFound: true, educationFormId: null }
  ]), { status: 'unresolved', educationFormId: null, reason: 'partial_form_resolution' })
})

test('8-9: Series plan fallback is allowed only when PlanLoad is entirely absent', () => {
  assert.deepEqual(selectSeriesEducationalPlanSet([], 583), { source: 'series_plan', planIds: [583] })
  assert.deepEqual(selectSeriesEducationalPlanSet([100, 101], 583), { source: 'plan_load', planIds: [100, 101] })
})

test('10-14: operational and derived course rules are strict', () => {
  const operational = resolveSeriesTimeScopeFromEvidence(evidence({ operationalCourseNo: 3, derivedCourseNos: [3] }))
  assert.equal(operational.status, 'resolved')
  if (operational.status === 'resolved') assert.equal(operational.sources.course, 'series')

  const mismatch = resolveSeriesTimeScopeFromEvidence(evidence({ operationalCourseNo: 3, derivedCourseNos: [2] }))
  assert.equal(mismatch.status, 'resolved')
  assert.ok(mismatch.warnings.includes('course_mismatch'))

  const derived = resolveSeriesTimeScopeFromEvidence(evidence({ operationalCourseNo: null, derivedCourseNos: [2] }))
  assert.equal(derived.status, 'resolved')
  assert.ok(derived.warnings.includes('course_derived'))

  assert.equal(resolveSeriesTimeScopeFromEvidence(evidence({ operationalCourseNo: null, derivedCourseNos: [1, 2] })).status, 'ambiguous')
  assert.equal(resolveSeriesTimeScopeFromEvidence(evidence({ operationalCourseNo: null, derivedCourseNos: [] })).reason, 'missing_course')
})

test('15-17: legacy Series and browser context cannot affect the server resolver', () => {
  const server = readFileSync('lib/education-level-server.ts', 'utf8')
  const sql = readFileSync('sql/resolve_education_level_for_series.sql', 'utf8')
  assert.doesNotMatch(server, /typeBusinessId|SeriesContext|sessionStorage|localStorage/)
  assert.doesNotMatch(sql, /type_business_id|form_educ_id/i)
})

test('18: valid draft scope resolves after canonical checks', () => {
  const result = resolveDraftTimeScopeFromEvidence({
    timetableId: 2204, timetableExists: true, courseNo: 1,
    educationLevelId: 2, educationFormId: 1,
    canonicalEducationLevel: resolvedPlanLevel, canonicalEducationForm: resolvedForm
  })
  assert.equal(result.status, 'resolved')
})

test('19: draft education level mismatch is explicit', () => {
  const result = resolveDraftTimeScopeFromEvidence({
    timetableId: 2204, timetableExists: true, courseNo: 1,
    educationLevelId: 1, educationFormId: 1,
    canonicalEducationLevel: resolvedPlanLevel, canonicalEducationForm: resolvedForm
  })
  assert.deepEqual(result, { status: 'mismatch', scope: null, field: 'education_level', expectedId: 2, providedId: 1 })
})

test('20: draft education form mismatch is explicit', () => {
  const result = resolveDraftTimeScopeFromEvidence({
    timetableId: 2204, timetableExists: true, courseNo: 1,
    educationLevelId: 2, educationFormId: 2,
    canonicalEducationLevel: resolvedPlanLevel, canonicalEducationForm: resolvedForm
  })
  assert.deepEqual(result, { status: 'mismatch', scope: null, field: 'education_form', expectedId: 1, providedId: 2 })
})
