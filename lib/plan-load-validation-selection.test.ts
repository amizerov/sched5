import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { selectPlanLoadsRequiringValidation } from './plan-load-validation-selection.ts'

const stored = {
  nfirm: 5,
  subPlanId: 100,
  compTermId: 200,
  subjectId: 300,
  classTypeId: 1,
  yearEnter: 2025,
  numTerm: 1,
  hoursPerWeek: 2,
  weeksCount: 18,
  audienceId: 400
}

test('unchanged historical link is not revalidated during an ordinary edit', () => {
  assert.deepEqual(selectPlanLoadsRequiringValidation([{ ...stored }], [{ ...stored }]), [])
})

test('new link is selected for server validation', () => {
  const added = { ...stored, compTermId: 201 }
  assert.deepEqual(selectPlanLoadsRequiringValidation([{ ...stored }, added], [{ ...stored }]), [added])
})

test('materially changed link is selected for server validation', () => {
  const changed = { ...stored, hoursPerWeek: 4 }
  assert.deepEqual(selectPlanLoadsRequiringValidation([changed], [{ ...stored }]), [changed])
})
