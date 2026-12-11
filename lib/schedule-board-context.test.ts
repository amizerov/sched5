import assert from 'node:assert/strict'
import test from 'node:test'

import type { ScheduleBoardData } from '@/app/schedule/board/types'
import {
  deriveScheduleBoardContextOptions,
  EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER,
  filterScheduleBoardData,
  normalizeScheduleBoardContextFilter
} from './schedule-board-context.ts'
import { buildScheduleBoardColumns } from './schedule-board-view.ts'
import { loadScheduleBoardDisplay, saveScheduleBoardDisplay } from './schedule-board-display.ts'

test('при возврате восстанавливаются неделя, схема и разрез того же рабочего расписания', (t) => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map<string, string>()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { sessionStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    } }
  })
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
    else Reflect.deleteProperty(globalThis, 'window')
  })

  const selected = { view: 'rooms', week: 5, bellSchemaId: 7 } as const
  saveScheduleBoardDisplay(2211, selected)
  assert.deepEqual(loadScheduleBoardDisplay(2211), selected)
  assert.equal(loadScheduleBoardDisplay(2216), null)

  const allWeeks = { view: 'teachers', week: null, bellSchemaId: 4 } as const
  saveScheduleBoardDisplay(2211, allWeeks)
  assert.deepEqual(loadScheduleBoardDisplay(2211), allWeeks)
})

const contexts = [
  { audienceId: 1, educationLevelId: 1, educationLevelName: 'Бакалавриат', educationFormId: 1, educationFormName: 'Очная', courseNo: 1, educPlanId: 10, educPlanName: 'План X' },
  { audienceId: 2, educationLevelId: 1, educationLevelName: 'Бакалавриат', educationFormId: 2, educationFormName: 'Заочная', courseNo: 2, educPlanId: 20, educPlanName: 'План Y' },
  { audienceId: 3, educationLevelId: 2, educationLevelName: 'Магистратура', educationFormId: 1, educationFormName: 'Очная', courseNo: 1, educPlanId: 30, educPlanName: 'План Z' }
]

const audience = (id: number) => ({ id, name: `Состав ${id}`, studentCount: id * 10 })
const event = (scheduleId: number, audienceIds: number[], roomId: number, teacherId: number) => ({
  scheduleId,
  scheduleRefs: [],
  seriesId: scheduleId,
  seriesSlotId: null,
  subjectName: `Предмет ${scheduleId}`,
  lessonType: 'Лекция',
  teacherName: `Преподаватель ${teacherId}`,
  teachers: [{ id: teacherId, name: `Преподаватель ${teacherId}` }],
  dayOfWeek: 0,
  pairNumber: 1,
  startTime: '08:30',
  endTime: '10:00',
  roomId,
  roomName: `Ауд. ${roomId}`,
  startWeek: 1,
  endWeek: 18,
  skipWeeks: 0,
  audienceId: audienceIds[0],
  audiences: audienceIds.map(audience),
  studyGroups: audienceIds.map((audienceId) => ({
    id: 1000 + audienceId,
    name: `Группа ${audienceId}`,
    studentCount: audienceId * 10,
    audienceIds: [audienceId]
  })),
  occurrenceCount: 18,
  firstLessonDate: null,
  lastLessonDate: null,
  isManualOverride: false,
  manualOverrideMask: 0,
  lockMask: 0
})

const data: ScheduleBoardData = {
  selectedAcademicYear: '2025-2026',
  selectedSemester: 1,
  periods: [],
  timeSlots: [],
  audiences: [audience(1), audience(2), audience(3)],
  studyGroups: [1, 2, 3].map((audienceId) => ({
    id: 1000 + audienceId,
    name: `Группа ${audienceId}`,
    studentCount: audienceId * 10,
    audienceIds: [audienceId]
  })),
  audienceContexts: contexts,
  events: [event(101, [1, 2], 11, 101), event(102, [3], 22, 202)],
  unassignedItems: [{
    key: 'series:1', seriesId: 1, subjectName: 'Очередь X', lessonType: 'Лекция', subPlanName: 'Подплан',
    audienceName: 'Состав 1, Состав 3', audienceIds: [1, 3], audienceNames: ['Состав 1', 'Состав 3'],
    studyGroups: [1, 3].map((audienceId) => ({ id: 1000 + audienceId, name: `Группа ${audienceId}`, studentCount: audienceId * 10, audienceIds: [audienceId] })),
    teacherName: 'Преподаватель 101', teacherIds: [101], teacherNames: ['Преподаватель 101'],
    roomId: null, roomName: null, studentCount: 40, totalHours: 18, remainingHours: 18,
    coveragePercent: 0, status: 'unassigned', reason: null, canCreateSeriesNow: false
  }],
  unassignedContextAvailable: true,
  unassignedError: null
}

test('Все does not change board collections', () => {
  assert.equal(filterScheduleBoardData(data, EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER), data)
})

test('level options are factual and unique', () => {
  const result = deriveScheduleBoardContextOptions(contexts, EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER)
  assert.deepEqual(result.educationLevels.map((item) => item.name), ['Бакалавриат', 'Магистратура'])
})

test('education level filters audiences and events', () => {
  const result = filterScheduleBoardData(data, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educationLevelId: 2 })
  assert.deepEqual(result.audiences.map((item) => item.id), [3])
  assert.deepEqual(result.events.map((item) => item.scheduleId), [102])
})

test('level cascades factual forms', () => {
  const result = deriveScheduleBoardContextOptions(contexts, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educationLevelId: 2 })
  assert.deepEqual(result.educationForms.map((item) => item.name), ['Очная'])
})

test('level and form cascade factual courses', () => {
  const result = deriveScheduleBoardContextOptions(contexts, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educationLevelId: 1, educationFormId: 2 })
  assert.deepEqual(result.courses.map((item) => item.id), [2])
})

test('level, form and course cascade factual plans', () => {
  const result = deriveScheduleBoardContextOptions(contexts, { educationLevelId: 1, educationFormId: 1, courseNo: 1, educPlanId: null })
  assert.deepEqual(result.educPlans.map((item) => item.id), [10])
})

test('specific plan keeps a shared event through its matching audience', () => {
  const result = filterScheduleBoardData(data, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educPlanId: 10 })
  assert.deepEqual(result.events.map((item) => item.scheduleId), [101])
  assert.deepEqual(result.events[0].audiences.map((item) => item.id), [1])
  assert.deepEqual(result.events[0].studyGroups.map((item) => item.id), [1001])
})

test('foreign event disappears when none of its audiences match', () => {
  const result = filterScheduleBoardData(data, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educPlanId: 30 })
  assert.deepEqual(result.events.map((item) => item.scheduleId), [102])
})

test('room and teacher columns contain only resources of remaining events', () => {
  const result = filterScheduleBoardData(data, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educPlanId: 30 })
  assert.deepEqual(buildScheduleBoardColumns('rooms', result.audiences, result.studyGroups, result.events).map((item) => item.key), ['room:22'])
  assert.deepEqual(buildScheduleBoardColumns('teachers', result.audiences, result.studyGroups, result.events).map((item) => item.key), ['teacher:202'])
})

test('unassigned queue uses the same shared-audience semantics', () => {
  const result = filterScheduleBoardData(data, { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER, educPlanId: 30 })
  assert.equal(result.unassignedItems.length, 1)
  assert.deepEqual(result.unassignedItems[0].audienceIds, [3])
  assert.deepEqual(result.unassignedItems[0].studyGroups.map((item) => item.id), [1003])
})

test('changing an upper filter invalidates incompatible lower values', () => {
  const result = normalizeScheduleBoardContextFilter(contexts, {
    educationLevelId: 2,
    educationFormId: 2,
    courseNo: 2,
    educPlanId: 20
  })
  assert.deepEqual(result, { educationLevelId: 2, educationFormId: null, courseNo: null, educPlanId: null })
})

test('invalid restored level clears the complete cascade', () => {
  const result = normalizeScheduleBoardContextFilter(contexts, {
    educationLevelId: 999,
    educationFormId: 1,
    courseNo: 1,
    educPlanId: 10
  })
  assert.deepEqual(result, EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER)
})
