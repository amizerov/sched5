import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateAudienceCount } from './audience-counts'

test('stream planned count is the sum of unique group expected counts without rosters', () => {
  const result = calculateAudienceCount({
    type: 'stream',
    expectedCount: null,
    actualMemberCount: 0,
    children: [
      { id: 101, type: 'group', expectedCount: 20 },
      { id: 102, type: 'group', expectedCount: 20 },
      { id: 101, type: 'group', expectedCount: 20 }
    ]
  })
  assert.deepEqual(result, { plannedCount: 40, effectiveCount: 40 })
})

test('group planned count is independent from actual roster size', () => {
  const result = calculateAudienceCount({ type: 'group', expectedCount: 20, actualMemberCount: 7 })
  assert.deepEqual(result, { plannedCount: 20, effectiveCount: 20 })
})

test('actual roster is fallback only when no plan count exists', () => {
  const result = calculateAudienceCount({ type: 'group', expectedCount: null, actualMemberCount: 7 })
  assert.deepEqual(result, { plannedCount: null, effectiveCount: 7 })
})
