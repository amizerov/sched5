import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { findInvalidAudienceStudentIds, studentBelongsToSubPlan } from './plan-load-audience-validation-core.ts'

test('PlanLoad audience validation rejects a foreign student', () => {
  assert.deepEqual(findInvalidAudienceStudentIds([1, 2, 3], [1, 2, 999]), [999])
})

test('Entrant_Subplan membership includes a student in a non-physical subplan', () => {
  assert.equal(studentBelongsToSubPlan({
    targetSubPlanId: 15,
    targetSubPlanNumber: 15,
    physicalSubPlanId: 7,
    entrantSubPlanIds: [8, 15]
  }), true)
})
