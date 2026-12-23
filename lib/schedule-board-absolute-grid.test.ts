import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import ScheduleBoardGrid from '../app/schedule/board/components/ScheduleBoardGrid'
import ScheduleBoardLessonDetails from '../app/schedule/board/components/ScheduleBoardLessonDetails'
import type { ScheduleBoardEvent, ScheduleBoardTimeSlot } from '../app/schedule/board/types'
import { scheduleBoardEventKey } from './schedule-board-view'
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
  weekParity: 0,
  audienceId: 53,
  audiences: [{ id: 53, name: '053М2025_24', studentCount: 9 }],
  studyGroups: [],
  occurrenceCount: 18,
  firstLessonDate: '2025-09-04',
  lastLessonDate: '2025-12-25',
  isManualOverride: false,
  manualOverrideMask: 0,
  lockMask: 0
}

test('a stream renders a wide card and an identified continuation without covering the unrelated column', () => {
  const stream = { id: 408, name: '1 курс 1 поток', studentCount: 60, audienceType: 'stream' }
  const studyGroups = [
    { id: 398, name: '101', studentCount: 20, audienceIds: [408], isLocal: true },
    { id: 399, name: '102', studentCount: 20, audienceIds: [408], isLocal: true },
    { id: 400, name: '103', studentCount: 20, audienceIds: [99], isLocal: true },
    { id: 403, name: '104', studentCount: 20, audienceIds: [408], isLocal: true }
  ]
  const html = renderToStaticMarkup(createElement(ScheduleBoardGrid, {
    audiences: [stream],
    studyGroups,
    events: [{ ...thursdayEvent, audiences: [stream], studyGroups: studyGroups.filter((group) => group.id !== 400) }],
    unassignedItems: [],
    draggedUnassignedItem: null,
    timeSlots,
    view: 'audiences',
    presentation: true
  }))

  assert.equal(Array.from(html.matchAll(/data-schedule-event="381"/g)).length, 2)
  assert.match(html, /data-schedule-event="381"[^>]*left:6px;width:calc\(200% - 12px\)/)
  assert.equal(Array.from(html.matchAll(/Практикум · Поток · 1 курс 1 поток/g)).length, 2)
  assert.equal(Array.from(html.matchAll(/items-stretch text-center/g)).length, 2)
  assert.equal(Array.from(html.matchAll(/w-full flex-wrap items-baseline justify-evenly gap-x-4/g)).length, 1)
  assert.doesNotMatch(html, /data-board-resource="audience:408"/)
})

test('режим по преподавателям изолирует слои сетки и закрепляет непрозрачную колонку поверх карточек', () => {
  const html = renderToStaticMarkup(createElement(ScheduleBoardGrid, {
    audiences: thursdayEvent.audiences,
    events: [{ ...thursdayEvent, teachers: [{ id: 10, name: 'Преподаватель' }] }],
    unassignedItems: [],
    draggedUnassignedItem: null,
    timeSlots,
    view: 'teachers',
    presentation: true
  }))

  assert.match(html, /<div class="isolate [^"]*overflow-auto[^"]*"><table/)
  assert.match(html, /<thead><tr><th class="sticky left-0 top-0 z-30\b/)
  assert.match(html, /<th class="sticky top-0 z-20\b[^>]*><div[^>]*>Преподаватель/)
  assert.match(html, /<tbody class="relative z-0">[\s\S]*?<th class="sticky left-0 z-30\b[^"]*bg-\[#fffdf8\] /)
  assert.match(html, /data-schedule-event="381"[^>]*class="absolute z-10\b/)
})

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
  assert.doesNotMatch(thursday, /aria-haspopup="dialog"/)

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

test('карточки чередующихся занятий открывают детали с обеих половин, редактор доступен из диалога', () => {
  const first = {
    ...thursdayEvent,
    skipWeeks: 1,
    weekParity: 1,
    scheduleRefs: [{ id: 381, rowVersion: '01', lessonDate: '2025-09-04' }]
  }
  const second = {
    ...first,
    scheduleId: 382,
    seriesId: 1410,
    subjectName: 'Занятие нижней недели',
    weekParity: 2,
    teachers: [{ id: 10, name: 'Иванов Иван Иванович' }],
    audiences: [...first.audiences, { id: 54, name: 'Второй поток', studentCount: 32 }],
    scheduleRefs: [
      { id: 382, rowVersion: '01', lessonDate: '2025-09-11' },
      { id: 383, rowVersion: '02', lessonDate: '2025-09-25' }
    ]
  }
  const gridProps = {
    audiences: first.audiences,
    events: [first, { ...second, audiences: first.audiences }],
    unassignedItems: [],
    draggedUnassignedItem: null,
    timeSlots,
    view: 'audiences' as const,
    presentation: false,
    onOpenDetails: () => {}
  }
  const html = renderToStaticMarkup(createElement(ScheduleBoardGrid, gridProps))

  const controls = html.match(/<button[^>]*aria-haspopup="dialog"[^>]*>[\s\S]*?<\/button>/g) ?? []
  assert.equal(controls.length, 2)
  assert.match(html, /data-lane-count="1"[^>]*>\s*<div data-week-half="1" class="[^"]*top-0 h-1\/2"/)
  assert.match(html, /data-week-half="2" class="[^"]*bottom-0 h-1\/2"/)
  assert.match(controls[0], /Абсолютное занятие.*Нечётные/)
  assert.match(controls[1], /Занятие нижней недели.*Чётные/)
  assert.doesNotMatch(html, /clip-path|Ресурс занят/)
  assert.doesNotMatch(html, /href="\/schedule\/series\//)
  const evenOnly = { ...gridProps, events: [{ ...second, audiences: first.audiences }] }
  const regular = renderToStaticMarkup(createElement(ScheduleBoardGrid, evenOnly))
  assert.match(regular, /data-week-half="2"/)
  assert.doesNotMatch(regular, /data-week-half="1"/)
  const specificWeek = renderToStaticMarkup(createElement(ScheduleBoardGrid, { ...evenOnly, showAlternatingWeeks: false }))
  assert.match(specificWeek, /Занятие нижней недели/)
  assert.doesNotMatch(specificWeek, /data-week-half/)

  const details = renderToStaticMarkup(createElement(ScheduleBoardLessonDetails, { event: second, onClose: () => {} }))
  assert.match(details, /<dialog/)
  assert.match(details, /Через неделю · нижняя неделя/)
  assert.match(details, /11\.09\.2025 — 25\.09\.2025/)
  assert.match(details, /Иванов Иван Иванович/)
  assert.match(details, /053М2025_24, Второй поток/)
  assert.match(details, /href="\/schedule\/series\/1410\?from=board"[^>]*>Открыть редактор/)
})

test('сетка определяет чётность по начальной неделе слота', () => {
  const source = readFileSync('sql/fetch_schedule_board.sql', 'utf8')
  assert.match(source, /ss\.skip_weeks = 1 AND ss\.start_week > 0\s+THEN CASE WHEN ss\.start_week % 2 = 1 THEN 1 ELSE 2 END/)
  assert.doesNotMatch(source, /\bs\.week_parity\b/)
})

test('фильтр составов сохраняет ключ карточки, а разные диапазоны недель различаются', () => {
  const firstKey = scheduleBoardEventKey(thursdayEvent)
  const filtered = { ...thursdayEvent, audiences: [] }
  assert.equal(scheduleBoardEventKey(filtered), firstKey)
  assert.notEqual(scheduleBoardEventKey({ ...thursdayEvent, endWeek: 10 }), firstKey)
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
