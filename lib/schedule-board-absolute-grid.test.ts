import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import ScheduleBoardGrid from '../app/schedule/board/components/ScheduleBoardGrid'
import type { ScheduleBoardEvent, ScheduleBoardTimeSlot } from '../app/schedule/board/types'
import {
  buildScheduleBoardLaneLayout,
  buildScheduleBoardTimeline,
  resolveScheduleBoardGuideAtPosition,
  scheduleBoardIntervalsOverlap,
  scheduleBoardTimeGeometry
} from './schedule-board-absolute-layout'

const timeSlots: ScheduleBoardTimeSlot[] = [
  { pairNumber: 1, startTime: '08:30', endTime: '10:00' },
  { pairNumber: 2, startTime: '10:15', endTime: '11:45' },
  { pairNumber: 3, startTime: '12:00', endTime: '13:30' },
  { pairNumber: 4, startTime: '14:15', endTime: '15:45' },
  { pairNumber: 5, startTime: '16:00', endTime: '17:30' },
  { pairNumber: 6, startTime: '17:45', endTime: '19:15' }
]

const thursdayEvent: ScheduleBoardEvent = {
  scheduleId: 381,
  scheduleRefs: [],
  seriesId: 1409,
  seriesSlotId: 1786,
  subjectName: 'Абсолютное занятие',
  lessonType: 'Практикум',
  teacherName: null,
  teachers: [],
  dayOfWeek: 3,
  pairNumber: null,
  startTime: '12:00',
  endTime: '14:15',
  roomId: 413,
  roomName: '413',
  startWeek: 1,
  endWeek: 18,
  skipWeeks: 0,
  audienceId: 53,
  audiences: [{ id: 53, name: '053М2025_24', studentCount: 9 }],
  occurrenceCount: 18,
  firstLessonDate: '2025-09-04',
  lastLessonDate: '2025-12-25',
  isManualOverride: false,
  manualOverrideMask: 0,
  lockMask: 0
}

test('pairless Thursday event is rendered inside the absolute Thursday timeline without an outside-pairs row', () => {
  const html = renderToStaticMarkup(createElement(ScheduleBoardGrid, {
    audiences: thursdayEvent.audiences,
    events: [thursdayEvent],
    unassignedItems: [],
    draggedUnassignedItem: null,
    timeSlots,
    view: 'audiences',
    presentation: true
  }))

  assert.doesNotMatch(html, /Вне пар/)
  const thursdayStart = html.indexOf('data-board-day="3"')
  const fridayStart = html.indexOf('data-board-day="4"')
  assert.ok(thursdayStart >= 0 && fridayStart > thursdayStart)
  const thursday = html.slice(thursdayStart, fridayStart)
  assert.match(thursday, /data-schedule-event="381"/)
  assert.match(thursday, /data-start-time="12:00"/)
  assert.match(thursday, /data-end-time="14:15"/)

  const timeline = buildScheduleBoardTimeline(timeSlots, [thursdayEvent])
  const geometry = scheduleBoardTimeGeometry(thursdayEvent, timeline)
  const thirdPair = scheduleBoardTimeGeometry(timeSlots[2], timeline)
  const fourthPair = scheduleBoardTimeGeometry(timeSlots[3], timeline)
  assert.ok(geometry)
  assert.ok(thirdPair)
  assert.ok(fourthPair)
  assert.equal(geometry.topPercent, thirdPair.topPercent, 'the card must start on the 12:00 guide')
  assert.ok(
    thirdPair.topPercent + thirdPair.heightPercent > geometry.topPercent
      && thirdPair.topPercent + thirdPair.heightPercent < geometry.topPercent + geometry.heightPercent,
    'the 13:30 guide must cross the card interior'
  )
  assert.ok(
    Math.abs((geometry.topPercent + geometry.heightPercent) - fourthPair.topPercent) < 1e-9,
    'the card must end on the 14:15 guide'
  )
  assert.ok(thursday.includes(`top:${geometry.topPercent}%`))
  assert.ok(thursday.includes(`height:${geometry.heightPercent}%`))
})

test('board conflicts use factual interval overlap instead of pair labels', () => {
  assert.equal(
    scheduleBoardIntervalsOverlap(
      { startTime: '12:00', endTime: '14:15' },
      { startTime: '13:30', endTime: '15:00' }
    ),
    true
  )
  assert.equal(
    scheduleBoardIntervalsOverlap(
      { startTime: '12:00', endTime: '14:15' },
      { startTime: '14:15', endTime: '15:45' }
    ),
    false
  )
})

test('timeline expands beyond bell guides for earlier and later factual events', () => {
  const timeline = buildScheduleBoardTimeline(timeSlots, [
    { startTime: '07:20', endTime: '08:00' },
    { startTime: '19:45', endTime: '20:20' }
  ])
  assert.equal(timeline.startMinute, 7 * 60 + 15)
  assert.equal(timeline.endMinute, 20 * 60 + 30)
})

test('overlapping events share column width while non-overlapping groups keep full width', () => {
  const lanes = buildScheduleBoardLaneLayout([
    { scheduleId: 1, startTime: '12:00', endTime: '14:15' },
    { scheduleId: 2, startTime: '13:30', endTime: '15:00' },
    { scheduleId: 3, startTime: '16:00', endTime: '17:30' }
  ])
  assert.deepEqual(lanes.get(1), { lane: 0, laneCount: 2 })
  assert.deepEqual(lanes.get(2), { lane: 1, laneCount: 2 })
  assert.deepEqual(lanes.get(3), { lane: 0, laneCount: 1 })
})

test('permanent absolute cell resolves a factual bell guide from pointer geometry', () => {
  const timeline = buildScheduleBoardTimeline(timeSlots, [thursdayEvent])
  const thirdPair = scheduleBoardTimeGeometry(timeSlots[2], timeline)
  assert.ok(thirdPair)
  const pointer = thirdPair.topPercent + thirdPair.heightPercent / 2
  assert.equal(resolveScheduleBoardGuideAtPosition(timeSlots, timeline, pointer), timeSlots[2])
})
