import assert from 'node:assert/strict'
import test from 'node:test'
import { occupiesPair } from './schedule-grid-occupancy.ts'

test('factual occupancy is projected to every intersecting pair interval', () => {
  const busy = { day: 1, slot: 0, paraNum: 1, startTime: '10:00', endTime: '12:30' }

  assert.equal(occupiesPair(busy, 1, 0, { startTime: '08:30', endTime: '10:00' }), false)
  assert.equal(occupiesPair(busy, 1, 1, { startTime: '10:15', endTime: '11:45' }), true)
  assert.equal(occupiesPair(busy, 1, 2, { startTime: '12:00', endTime: '13:30' }), true)
})

test('factual time wins over pair metadata', () => {
  const busy = { day: 2, slot: 4, paraNum: 3, startTime: '14:30', endTime: '16:00' }

  assert.equal(occupiesPair(busy, 2, 2, { startTime: '12:00', endTime: '13:30' }), false)
  assert.equal(occupiesPair(busy, 2, 3, { startTime: '14:15', endTime: '15:45' }), true)
})

test('legacy occupancy without paraNum falls back to slot index', () => {
  assert.equal(occupiesPair(
    { day: 3, slot: 5 },
    3,
    5,
    { startTime: '17:45', endTime: '19:15' }
  ), true)
})
