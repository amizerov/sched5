import assert from 'node:assert/strict'
import test from 'node:test'
import { occupiesPair } from './schedule-grid-occupancy.ts'

test('busy pair remains occupied when another bell scheme has different times', () => {
  const busy = { day: 1, slot: 0, paraNum: 1 }

  assert.equal(occupiesPair(busy, 1, 0), true)
  assert.equal(occupiesPair(busy, 1, 1), false)
})

test('canonical pair number wins over scheme-specific clock time and stale slot index', () => {
  const busy = { day: 2, slot: 4, paraNum: 3 }

  assert.equal(occupiesPair(busy, 2, 2), true)
  assert.equal(occupiesPair(busy, 2, 4), false)
})

test('legacy occupancy without paraNum falls back to slot index', () => {
  assert.equal(occupiesPair({ day: 3, slot: 5 }, 3, 5), true)
})
