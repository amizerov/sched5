import assert from 'node:assert/strict'
import test from 'node:test'
import {
  normalizeSeriesOccupancy,
  type OccupancySourceIdentity
} from './series-occupancy'

const identity = (
  sourceSlotId: number,
  overrides: Partial<OccupancySourceIdentity> = {}
): OccupancySourceIdentity => ({
  sourceSlotId,
  seriesId: sourceSlotId + 1000,
  seriesName: `Series ${sourceSlotId}`,
  day: 0,
  startTime: '10:00',
  endTime: '11:30',
  startWeek: 1,
  endWeek: 18,
  skipWeeks: 0,
  ...overrides
})

test('teacher, listeners and room of one SeriesSlot become one occupancy interval', () => {
  const shared = identity(501, { startWeek: 2, endWeek: 16, skipWeeks: 1 })
  const result = normalizeSeriesOccupancy({
    teachers: [
      { ...shared, prepodId: 9 },
      { ...shared, prepodId: 7 },
      { ...shared, prepodId: 9 }
    ],
    rooms: [{ ...shared, roomId: 121, roomName: 'Ауд. 121', roomNumber: '121' }],
    listeners: [{
      ...shared,
      busyStudentCount: 3,
      selectedStudentCount: 7,
      studentIds: [103, 101, 103, 102]
    }]
  })

  assert.equal(result.length, 1)
  assert.equal(result[0].sourceSlotId, 501)
  assert.deepEqual(result[0].teacher?.matchingTeacherIds, [7, 9])
  assert.deepEqual(result[0].listeners, {
    occupiedCount: 3,
    selectedCount: 7,
    studentIds: [101, 102, 103]
  })
  assert.equal(result[0].room?.roomId, 121)
  assert.deepEqual(
    { startWeek: result[0].startWeek, endWeek: result[0].endWeek, skipWeeks: result[0].skipWeeks },
    { startWeek: 2, endWeek: 16, skipWeeks: 1 }
  )
})

test('equal day and time do not merge different sourceSlotId values', () => {
  const result = normalizeSeriesOccupancy({
    teachers: [
      { ...identity(501), prepodId: 7 },
      { ...identity(777), prepodId: 7 }
    ],
    rooms: [],
    listeners: []
  })

  assert.deepEqual(result.map((interval) => interval.sourceSlotId), [501, 777])
})

test('listener occupancy uses distinct student ids and never sums slot counts', () => {
  const shared = identity(501)
  const result = normalizeSeriesOccupancy({
    teachers: [],
    rooms: [],
    listeners: [
      { ...shared, busyStudentCount: 2, selectedStudentCount: 7, studentIds: [1, 2] },
      { ...shared, busyStudentCount: 2, selectedStudentCount: 7, studentIds: [2, 3] }
    ]
  })

  assert.deepEqual(result[0].listeners, {
    occupiedCount: 3,
    selectedCount: 7,
    studentIds: [1, 2, 3]
  })
})

test('one sourceSlotId cannot silently combine inconsistent factual intervals', () => {
  assert.throws(() => normalizeSeriesOccupancy({
    teachers: [{ ...identity(501), prepodId: 7 }],
    rooms: [{
      ...identity(501, { startTime: '12:00', endTime: '13:30' }),
      roomId: 121,
      roomName: 'Ауд. 121',
      roomNumber: '121'
    }],
    listeners: []
  }), /inconsistent startTime/)
})
