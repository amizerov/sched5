import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { buildPlacementCheck, collectRoomCapacityWarnings, parseRoomCapacity, resolveListenerCount } from './schedule-placement.ts'

const baseFacts = {
  startDt: '2025-09-24T10:15:00',
  endDt: '2025-09-24T11:45:00',
  roomId: 595,
  roomName: 'Ауд. 126, 6-п (30 мест)',
  teacherIds: [14967],
  audienceIds: [130],
  listenerCount: 28,
  roomCapacity: 30,
  conflicts: []
}

test('allows a placement without conflicts and with sufficient room capacity', () => {
  const result = buildPlacementCheck(baseFacts)
  assert.equal(result.allowed, true)
  assert.deepEqual(result.violations, [])
})

test('reports room, teacher and student overlaps with the conflicting lesson id', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    conflicts: [{
      scheduleId: 8241,
      seriesName: 'Биофизика — лекция',
      startDt: '2025-09-24T10:15:00',
      endDt: '2025-09-24T11:45:00',
      roomConflict: true,
      teacherOverlapCount: 1,
      studentOverlapCount: 12,
      audienceOverlapCount: 1
    }]
  })

  assert.equal(result.allowed, false)
  assert.deepEqual(
    result.violations.map((violation) => violation.ruleCode),
    ['ROOM_OVERLAP', 'TEACHER_OVERLAP', 'STUDENT_OVERLAP']
  )
  assert.ok(result.violations.every((violation) => violation.conflictingScheduleIds.includes(8241)))
})

test('uses the audience overlap fallback when compositions have no expanded students', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    conflicts: [{
      scheduleId: 8242,
      seriesName: 'Практикум',
      startDt: '2025-09-24T10:15:00',
      endDt: '2025-09-24T11:45:00',
      roomConflict: false,
      teacherOverlapCount: 0,
      studentOverlapCount: 0,
      audienceOverlapCount: 1
    }]
  })

  assert.equal(result.allowed, false)
  assert.equal(result.violations[0]?.ruleCode, 'AUDIENCE_OVERLAP')
})

test('allows placement with an empty group and warns when its size is unknown', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    listenerCount: null
  })

  assert.equal(result.allowed, true)
  assert.equal(result.violations[0]?.ruleCode, 'LISTENER_COUNT_UNKNOWN')
  assert.equal(result.violations[0]?.severity, 'soft')
})

test('allows an undersized room and reports its capacity and listener count', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    roomName: 'Ауд. 248, 2-й уч (17 мест)',
    listenerCount: 20,
    roomCapacity: 17
  })

  assert.equal(result.allowed, true)
  assert.equal(result.violations[0]?.ruleCode, 'ROOM_CAPACITY')
  assert.equal(result.violations[0]?.severity, 'soft')
  const warnings = new Set<string>()
  collectRoomCapacityWarnings(warnings, result)
  collectRoomCapacityWarnings(warnings, result)
  assert.deepEqual([...warnings], ['Ауд. 248, 2-й уч: мест — 17, слушателей — 20.'])
})

test('still blocks a room overlap when the room is also undersized', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    roomCapacity: 17,
    conflicts: [{
      scheduleId: 8241,
      seriesName: 'Лекция',
      startDt: baseFacts.startDt,
      endDt: baseFacts.endDt,
      roomConflict: true,
      teacherOverlapCount: 0,
      studentOverlapCount: 0,
      audienceOverlapCount: 0
    }]
  })

  assert.equal(result.allowed, false)
  assert.deepEqual(result.violations.map(({ ruleCode, severity }) => [ruleCode, severity]), [
    ['ROOM_OVERLAP', 'hard'],
    ['ROOM_CAPACITY', 'soft']
  ])
})

test('reads room capacity from the saved room label when the catalog lookup is unavailable', () => {
  assert.equal(parseRoomCapacity('Ауд. 557, б-п (70 мест)'), 70)
})

test('uses the editor listener count only when canonical and expected counts are absent', () => {
  assert.equal(resolveListenerCount(79, null, 12), 79)
  assert.equal(resolveListenerCount(0, 25, 79), 25)
  assert.equal(resolveListenerCount(0, null, 79), 79)
})

test('rejects an invalid time interval', () => {
  const result = buildPlacementCheck({
    ...baseFacts,
    startDt: '2025-09-24T11:45:00',
    endDt: '2025-09-24T10:15:00'
  })

  assert.equal(result.allowed, false)
  assert.equal(result.violations[0]?.ruleCode, 'INVALID_INTERVAL')
})
