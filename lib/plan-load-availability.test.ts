import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { getPlanLoadAvailability } from './plan-load-availability.ts'

test('an uncovered schedulable load without an audience can open series creation', () => {
  assert.deepEqual(getPlanLoadAvailability({
    isSchedulable: true,
    resolutionReason: null,
    coverageStatus: 'uncovered',
    audienceIsAmbiguous: false,
    selectedAudienceMemberCount: null
  }), {
    canCreateSeriesNow: true,
    needsAudienceSelection: true,
    notSchedulableReason: null
  })
})

test('a covered load can create another series while retaining its covered status', () => {
  assert.equal(getPlanLoadAvailability({
    isSchedulable: true,
    resolutionReason: null,
    coverageStatus: 'covered',
    audienceIsAmbiguous: false,
    selectedAudienceMemberCount: 10
  }).canCreateSeriesNow, true)
})
