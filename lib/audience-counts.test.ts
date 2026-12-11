import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateAudienceCount, formatAudienceComposition } from './audience-counts'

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

test('a stream without a roster displays its planned size separately', () => {
  const { plannedCount } = calculateAudienceCount({ type: 'stream', actualMemberCount: 0, childExpectedCount: 140 })
  assert.equal(formatAudienceComposition({ groupCount: 7, individualCount: 0, plannedCount, actualCount: 0 }),
    '7 групп · 0 индивидуальных · Плановая: 140 студентов · Фактическая: не уточнена')
})
