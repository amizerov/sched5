import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { distinctPlanLoadAudienceIds, hasExactSeriesAudienceProjection } from './series-audience-invariants.ts'

test('series audiences equal distinct non-null PlanLoad audience ids', () => {
  const links = [{ audienceId: 81 }, { audienceId: 97 }, { audienceId: 81 }, { audienceId: null }]
  assert.deepEqual(distinctPlanLoadAudienceIds(links), [81, 97])
  assert.equal(hasExactSeriesAudienceProjection(links, [97, 81]), true)
  assert.equal(hasExactSeriesAudienceProjection(links, [81]), false)
})

test('a null PlanLoad audience never falls back to the sole series audience', () => {
  assert.deepEqual(distinctPlanLoadAudienceIds([{ audienceId: null }]), [])
  assert.equal(hasExactSeriesAudienceProjection([{ audienceId: null }], [104]), false)
})
