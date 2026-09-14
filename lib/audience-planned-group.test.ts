import assert from 'node:assert/strict'
import test from 'node:test'
import { isPlannedManualGroup } from './audience-planned-group'

test('allows a manual academic group linked only to an educational plan', () => {
  assert.equal(isPlannedManualGroup({
    type: 'group',
    educPlanId: 317,
    baseGroupId: null,
    sourceGroupIds: []
  }), true)
})

test('does not treat a group without a plan as a planned manual group', () => {
  assert.equal(isPlannedManualGroup({
    type: 'group',
    educPlanId: null,
    baseGroupId: null,
    sourceGroupIds: []
  }), false)
})

test('keeps NewStud-backed groups on the source-group path', () => {
  assert.equal(isPlannedManualGroup({
    type: 'group',
    educPlanId: 317,
    baseGroupId: 101,
    sourceGroupIds: [101]
  }), false)
})
