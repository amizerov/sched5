import assert from 'node:assert/strict'
import test from 'node:test'

import { sortRoomColumnsByCapacity } from './room-occupancy-grid.ts'

test('largest rooms are placed first and unknown capacities are placed last', () => {
  const result = sortRoomColumnsByCapacity([
    { name: '02', capacity: null },
    { name: '1918', capacity: 40 },
    { name: '1807', capacity: 148 },
    { name: '2022', capacity: 38 }
  ])

  assert.deepEqual(result.map((room) => room.name), ['1807', '1918', '2022', '02'])
})
