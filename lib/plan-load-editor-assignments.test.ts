import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { initialPlanLoadAssignment, planLoadAssignmentKey, shouldIncludePlanLoadInEditor } from './plan-load-editor-assignments.ts'

const base = {
  nfirm: 5,
  subPlanId: 2852,
  compTermId: 2167,
  classTypeId: 1,
  audienceId: null,
  coverageStatus: 'uncovered',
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

test('assignment key includes faculty, subplan, component and class type', () => {
  assert.equal(planLoadAssignmentKey(base), '5:2852:2167:1')
})
