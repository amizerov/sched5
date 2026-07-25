import assert from 'node:assert/strict'
import test from 'node:test'

import {
  formatBoardTimeAlternative,
  nearestBoardTimeTargets,
  normalizeBoardAlternativeSlots,
  rankBoardRoomCandidates
} from './schedule-board-alternatives.ts'

const slots = normalizeBoardAlternativeSlots([
  { pairNumber: 1, startTime: '08:30', endTime: '10:00' },
  { pairNumber: 2, startTime: '10:15', endTime: '11:45' },
  { pairNumber: 3, startTime: '12:00', endTime: '13:30' }
])

test('nearest time alternatives are ordered around the requested cell and exclude the source', () => {
  const candidates = nearestBoardTimeTargets({
    slots,
    requested: {
      dayOfWeek: 0,
      pairNumber: 2,
      startTime: '10:15',
      endTime: '11:45'
    },
    source: { dayOfWeek: 0, pairNumber: 1 },
    limit: 3
  })

  assert.deepEqual(
    candidates.map(({ dayOfWeek, pairNumber }) => [dayOfWeek, pairNumber]),
    [[0, 3], [1, 1], [1, 2]]
  )
  assert.equal(formatBoardTimeAlternative(candidates[0]), 'Пн, 3 пара (12:00–13:30)')
})

test('room alternatives reject insufficient capacity and prefer the current building', () => {
  const candidates = rankBoardRoomCandidates({
    rooms: [
      { id: 1, label: 'Текущая', value: 'Текущая', capacity: 70, buildingShort: 'ГЗ' },
      { id: 2, label: 'Малая', value: 'Малая', capacity: 75, buildingShort: 'ГЗ' },
      { id: 3, label: 'Подходящая рядом', value: 'Подходящая рядом', capacity: 80, buildingShort: 'ГЗ' },
      { id: 4, label: 'Подходящая далеко', value: 'Подходящая далеко', capacity: 90, buildingShort: 'Шув' }
    ],
    excludedRoomId: 1,
    listenerCount: 79,
    preferredBuilding: 'ГЗ'
  })

  assert.deepEqual(candidates.map((candidate) => candidate.id), [3, 4])
})
