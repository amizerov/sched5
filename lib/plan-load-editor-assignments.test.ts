import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  attachCreatedSeriesToPlanFlowLoads,
  initialPlanLoadAssignment,
  mergePlanLoadInputs,
  planLoadAssignmentKey,
  shouldIncludePlanLoadInEditor
} from './plan-load-editor-assignments.ts'

const base = {
  nfirm: 5,
  subPlanId: 2852,
  compTermId: 2167,
  classTypeId: 1,
  audienceId: null,
  coverageStatus: 'uncovered' as const,
  linkedSeriesIds: [1159],
  seriesAudienceAssignments: [{ seriesId: 1159, audienceId: null }]
}

test('a current-series PlanLoad with null audience remains editable', () => {
  assert.equal(shouldIncludePlanLoadInEditor(base, 1159), true)
  assert.deepEqual(initialPlanLoadAssignment(base, 1159), {
    audienceId: null,
    sourceAudienceIds: []
  })
})

test('an uncovered PlanLoad owned only by another series is not imported', () => {
  assert.equal(shouldIncludePlanLoadInEditor(base, 1110), false)
  assert.equal(initialPlanLoadAssignment({ ...base, audienceId: 78 }, 1110).audienceId, null)
})

test('a new uncovered PlanLoad without a series remains creatable', () => {
  assert.equal(shouldIncludePlanLoadInEditor({ ...base, linkedSeriesIds: [] }, null), true)
})

test('a partially covered PlanLoad remains creatable for another audience', () => {
  assert.equal(shouldIncludePlanLoadInEditor({ ...base, coverageStatus: 'partial' }, null), true)
})

test('assignment key includes faculty, subplan, component and class type', () => {
  assert.equal(planLoadAssignmentKey(base), '5:2852:2167:1')
})

const persisted = {
  ...base,
  codOrderId: 19,
  subjectId: 218,
  yearEnter: 2025,
  numTerm: 1,
  hoursPerWeek: 4,
  weeksCount: 18,
  specialTreatmentId: null,
  audienceId: 154
}

test('persisted PlanLoad repairs a stale edit context', () => {
  assert.deepEqual(mergePlanLoadInputs([], [persisted]), [persisted])
})

test('current editor values win over the persisted fallback', () => {
  const edited = { ...persisted, audienceId: 155 }
  assert.deepEqual(mergePlanLoadInputs([edited], [persisted]), [edited])
})

test('new series ownership is added only to saved PlanLoads', () => {
  const other = { ...persisted, compTermId: 9999 }
  const loads = [persisted, other].map((load) => ({
    ...load,
    subPlanName: 'Подплан',
    subPlanNum: null,
    audienceName: null,
    studentCount: 28,
    prepodId: null,
    prepodName: null,
    isSchedulable: true
  }))

  const attached = attachCreatedSeriesToPlanFlowLoads(loads, 1201, [persisted])
  assert.deepEqual(attached[0].linkedSeriesIds, [1159, 1201])
  assert.deepEqual(attached[1].linkedSeriesIds, [1159])
})
