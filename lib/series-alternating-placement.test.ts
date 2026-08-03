import assert from 'node:assert/strict'
import test from 'node:test'

import { findAlternatingStartWeek, weekPatternsOverlap } from './series-alternating-placement'

test('suggests the next week for a complementary alternating series', () => {
  assert.equal(findAlternatingStartWeek([
    { startWeek: 1, endWeek: 18, skipWeeks: 1 }
  ], 18, 1), 2)
})

test('does not suggest a week when another series occupies the complementary weeks', () => {
  assert.equal(findAlternatingStartWeek([
    { startWeek: 1, endWeek: 18, skipWeeks: 1 },
    { startWeek: 2, endWeek: 18, skipWeeks: 1 }
  ], 18, 1), null)
})

test('does not soften a weekly conflict', () => {
  assert.equal(findAlternatingStartWeek([
    { startWeek: 1, endWeek: 18, skipWeeks: 0 }
  ], 18, 1), null)
  assert.equal(weekPatternsOverlap(
    { startWeek: 2, endWeek: 18, skipWeeks: 1 },
    { startWeek: 1, endWeek: 18, skipWeeks: 0 },
    18
  ), true)
})
