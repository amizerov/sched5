import assert from 'node:assert/strict'
import test from 'node:test'

import type { ScheduleBoardEvent } from '@/app/schedule/board/types'
import { buildScheduleBoardColumns, eventColumnKeys, scheduleBoardEventSpans } from './schedule-board-view.ts'

const event: ScheduleBoardEvent = {
  scheduleId: 10,
  scheduleRefs: [
    { id: 10, rowVersion: '000000000000000A', lessonDate: '2025-09-03' },
    { id: 11, rowVersion: '000000000000000B', lessonDate: '2025-09-10' }
  ],
  seriesId: 20,
  seriesSlotId: 30,
  subjectName: 'Физиология растений',
  lessonType: 'Лекция',
  teacherName: 'Иванова И.И., Петров П.П.',
  teachers: [
    { id: 1, name: 'Иванова И.И.' },
    { id: 2, name: 'Петров П.П.' }
  ],
  dayOfWeek: 2,
  pairNumber: 3,
  startTime: '12:00',
  endTime: '13:30',
  roomId: 30,
  roomName: 'Ауд. М-1 (230 мест)',
  startWeek: 1,
  endWeek: 18,
  skipWeeks: 0,
  audienceId: 40,
  audiences: [
    { id: 40, name: 'Поток 3к. 1', studentCount: 85 },
    { id: 41, name: 'Поток 3к. 2', studentCount: 81 }
  ],
  studyGroups: [
    { id: 501, name: '201', studentCount: 24, audienceIds: [40] },
    { id: 502, name: '202', studentCount: 23, audienceIds: [40] },
    { id: 503, name: '203', studentCount: 25, audienceIds: [41] }
  ],
  occurrenceCount: 18,
  firstLessonDate: '2025-09-03',
  lastLessonDate: '2025-12-31',
  isManualOverride: false,
  manualOverrideMask: 0,
  lockMask: 0
}

test('one factual lesson expands listener streams into every study group', () => {
  assert.deepEqual(eventColumnKeys(event, 'audiences'), ['group:501', 'group:502', 'group:503'])
  const columns = buildScheduleBoardColumns('audiences', event.audiences, event.studyGroups, [event])
  assert.deepEqual(columns.map((column) => column.name), ['201', '202', '203'])
  assert.deepEqual(scheduleBoardEventSpans(event, 'audiences', columns), [
    { startColumnKey: 'group:501', columnCount: 3 }
  ])
})

test('a visual lesson band splits only when its study groups are not adjacent', () => {
  const columns = buildScheduleBoardColumns('audiences', event.audiences, [
    ...event.studyGroups,
    { id: 999, name: '202а', studentCount: 20, audienceIds: [99] }
  ], [event])
  assert.deepEqual(scheduleBoardEventSpans(event, 'audiences', columns), [
    { startColumnKey: 'group:501', columnCount: 2 },
    { startColumnKey: 'group:503', columnCount: 1 }
  ])
})

test('a stream uses its local group columns without merging groups that share an external number', () => {
  const stream = { id: 408, name: '1 курс 1 поток', studentCount: 140, audienceType: 'stream' }
  const groups = [
    { id: 398, name: '101', studentCount: 20, audienceIds: [408], isLocal: true },
    { id: 399, name: '102', studentCount: 20, audienceIds: [408], isLocal: true },
    { id: 398, name: '102а', studentCount: 20, audienceIds: [90] },
    { id: 402, name: '103', studentCount: 20, audienceIds: [408], isLocal: true }
  ]
  const lesson = { ...event, audiences: [stream], studyGroups: groups.filter((group) => group.isLocal) }
  const columns = buildScheduleBoardColumns('audiences', [stream], groups, [lesson])

  assert.deepEqual(columns.map((column) => column.key), ['local-group:398', 'local-group:399', 'group:398', 'local-group:402'])
  assert.deepEqual(scheduleBoardEventSpans(lesson, 'audiences', columns), [
    { startColumnKey: 'local-group:398', columnCount: 2 },
    { startColumnKey: 'local-group:402', columnCount: 1 }
  ])
})

test('a stream without groups stays visible with a warning and a subgroup has its own column', () => {
  const emptyStream = { id: 408, name: 'Поток без групп', studentCount: 0, audienceType: 'stream' }
  const subgroup = { id: 410, name: '201/1', studentCount: 10, audienceType: 'subgroup' }
  const lesson = { ...event, audiences: [emptyStream, subgroup, ...event.audiences], studyGroups: event.studyGroups }
  const columns = buildScheduleBoardColumns('audiences', lesson.audiences, lesson.studyGroups, [lesson])

  assert.deepEqual(eventColumnKeys(lesson, 'audiences'), ['group:501', 'group:502', 'group:503', 'audience:408', 'audience:410'])
  assert.equal(columns.find((column) => column.key === 'audience:408')?.warning, 'В потоке нет учебных групп')
  assert.equal(columns.find((column) => column.key === 'audience:410')?.warning, undefined)
  assert.deepEqual(scheduleBoardEventSpans(lesson, 'audiences', columns), [
    { startColumnKey: 'group:501', columnCount: 3 },
    { startColumnKey: 'audience:408', columnCount: 1 },
    { startColumnKey: 'audience:410', columnCount: 1 }
  ])
})

test('typed and legacy subgroups stay to the right of all groups without splitting a stream lesson', () => {
  const subgroup = { id: 410, name: '101_2', studentCount: 10, audienceType: 'subgroup', courseNo: 1, subgroupParentName: '101' }
  const legacy = { id: 434, name: '101_1', studentCount: 10, audienceType: 'group', courseNo: 1, subgroupParentName: '101' }
  const otherSubgroup = { ...subgroup, id: 411, name: '102_1', subgroupParentName: '102' }
  const stream = { id: 408, name: '1 курс 1 поток', studentCount: 40, audienceType: 'stream' }
  const streamGroups = [
    { id: 398, name: '101', studentCount: 20, audienceIds: [408], isLocal: true, courseNo: 1 },
    { id: 399, name: '102', studentCount: 20, audienceIds: [408], isLocal: true, courseNo: 1 }
  ]
  const lesson = { ...event, audiences: [stream], studyGroups: streamGroups }
  const groups = [
    ...streamGroups,
    { id: 434, name: '101_1', studentCount: 10, audienceIds: [434], isLocal: true, courseNo: 1 },
    { id: 517, name: '201', studentCount: 20, audienceIds: [518], isLocal: true, courseNo: 2 }
  ]
  const columns = buildScheduleBoardColumns('audiences', [stream, otherSubgroup, subgroup, legacy], groups, [lesson])
  assert.deepEqual(columns.map(({ name }) => name), ['101', '102', '201', '101_1', '101_2', '102_1'])
  assert.ok(columns.slice(3).every(({ subtitle }) => subtitle === 'Подгруппа · 10 студентов'))
  assert.deepEqual(scheduleBoardEventSpans(lesson, 'audiences', columns), [
    { startColumnKey: 'local-group:398', columnCount: 2 }
  ])
})

test('simultaneous subgroup lessons with different rooms stay in separate columns', () => {
  const parent = { id: 501, name: '106', studentCount: 20, audienceIds: [406], courseNo: 1 }
  const first = { id: 410, name: '106_1прак', studentCount: 10, audienceType: 'subgroup', subgroupParentName: parent.name, courseNo: 1 }
  const second = { ...first, id: 411, name: '106_2прак' }
  const firstLesson = { ...event, audiences: [first], studyGroups: [], roomId: 248, roomName: 'Ауд. 248' }
  const secondLesson = { ...event, audiences: [second], studyGroups: [], roomId: 727, roomName: 'Ауд. 727' }
  const columns = buildScheduleBoardColumns('audiences', [first, second], [parent], [firstLesson, secondLesson])
  assert.deepEqual(columns.map(({ name }) => name), ['106', '106_1прак', '106_2прак'])
  assert.deepEqual(scheduleBoardEventSpans(firstLesson, 'audiences', columns), [{ startColumnKey: 'audience:410', columnCount: 1 }])
  assert.deepEqual(scheduleBoardEventSpans(secondLesson, 'audiences', columns), [{ startColumnKey: 'audience:411', columnCount: 1 }])
})

test('one factual lesson is projected into every assigned teacher', () => {
  assert.deepEqual(eventColumnKeys(event, 'teachers'), ['teacher:1', 'teacher:2'])
})

test('room projection uses the canonical room id and exposes capacity', () => {
  assert.deepEqual(eventColumnKeys(event, 'rooms'), ['room:30'])
  assert.deepEqual(buildScheduleBoardColumns('rooms', [], [], [event]), [{
    key: 'room:30',
    name: 'Ауд. М-1 (230 мест)',
    subtitle: '230 мест',
    missing: false,
    roomId: 30,
    roomName: 'Ауд. М-1 (230 мест)'
  }])
})

test('teacherless lessons stay out of the teacher view but remain in the room view', () => {
  const missing = { ...event, roomId: null, roomName: null, teachers: [], teacherName: null }
  const teacherColumns = buildScheduleBoardColumns('teachers', [], [], [event, missing])
  assert.deepEqual(eventColumnKeys(missing, 'teachers'), [])
  assert.equal(teacherColumns.some((column) => column.key.startsWith('teacher:missing')), false)
  assert.deepEqual(eventColumnKeys(missing, 'rooms'), ['room:missing'])
})

test('unassigned series add their audience and teacher columns before placement', () => {
  const queued = {
    key: 'series:1201',
    seriesId: 1201,
    subjectName: 'Биохимия',
    lessonType: 'Лекция',
    subPlanName: 'Подплан',
    audienceName: 'Поток 3к. 3',
    audienceIds: [42],
    audienceNames: ['Поток 3к. 3'],
    studyGroups: [{ id: 504, name: '204', studentCount: 27, audienceIds: [42] }],
    teacherName: 'Сидоров С.С.',
    teacherIds: [3],
    teacherNames: ['Сидоров С.С.'],
    roomId: null,
    roomName: null,
    studentCount: 27,
    totalHours: 36,
    remainingHours: 36,
    coveragePercent: 0,
    status: 'unassigned' as const,
    reason: null,
    canCreateSeriesNow: false
  }

  assert.equal(buildScheduleBoardColumns('audiences', [], [], [], [queued])[0]?.key, 'group:504')
  assert.equal(buildScheduleBoardColumns('teachers', [], [], [], [queued])[0]?.key, 'teacher:3')
})
