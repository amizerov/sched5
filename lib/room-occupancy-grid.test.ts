import assert from 'node:assert/strict'
import test from 'node:test'

import { groupLessonsForParityDisplay, sortRoomColumnsByCapacity } from './room-occupancy-grid.ts'

test('largest rooms are placed first and unknown capacities are placed last', () => {
  const result = sortRoomColumnsByCapacity([
    { name: '02', capacity: null },
    { name: '1918', capacity: 40 },
    { name: '1807', capacity: 148 },
    { name: '2022', capacity: 38 }
  ])

  assert.deepEqual(result.map((room) => room.name), ['1807', '1918', '2022', '02'])
})

test('upper and lower week lessons share one diagonal display block', () => {
  const result = groupLessonsForParityDisplay([
    { id: 11, startTime: '10:45', endTime: '12:20', weekParity: 1 },
    { id: 12, startTime: '10:45', endTime: '12:20', weekParity: 2 },
    { id: 13, startTime: '10:45', endTime: '12:20', weekParity: 0 }
  ])

  assert.equal(result.length, 2)
  assert.deepEqual(result.map((block) => block.lessons.map((lesson) => lesson.id)), [[11, 12], [13]])
})

test('an unpaired alternating lesson keeps an empty diagonal half', () => {
  const [result] = groupLessonsForParityDisplay([
    { id: 21, startTime: '13:15', endTime: '14:50', weekParity: 2 }
  ])

  assert.deepEqual(result.lessons.map((lesson) => lesson.weekParity), [2])
})
