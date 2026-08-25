import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  allocateStorageSlotIndex,
  assignStorageSlotIndexes,
  absoluteIntervalsOverlap,
  createAbsolutePlacementFromGuide,
  movePlacementToDay,
  normalizeDraftPlacement,
  placementIdentity,
  placementsFromLegacyWeekTemplate,
  snapIntervalToBellBoundary,
  snapMinuteToBellBoundary,
  updatePlacementTime,
  updateAbsolutePlacement,
  type SeriesPlacement
} from './series-placement-state'

function placement(patch: Partial<SeriesPlacement>): SeriesPlacement {
  return {
    id: null,
    clientId: 'x',
    placementMode: 'free',
    day: 0,
    storageSlotIndex: null,
    canonicalPairIndex: null,
    paraNumId: null,
    paraNum: null,
    timeOverride: null,
    startTime: '09:00',
    endTime: '10:00',
    auditoriya: 'Ауд. 1',
    roomId: 1,
    startWeek: 1,
    endWeek: 18,
    skipWeeks: 0,
    comment: '',
    ...patch
  }
}

test('A: moving an existing placement preserves id and reallocates occupied storage index', () => {
  const source = placement({ id: 100, clientId: null, day: 0, storageSlotIndex: 0 })
  const target = placement({ id: 200, clientId: null, day: 1, storageSlotIndex: 0 })
  const moved = movePlacementToDay([source, target], placementIdentity(source), 1)

  assert.deepEqual(moved.find((item) => item.id === 100), { ...source, day: 1, storageSlotIndex: 1 })
  assert.deepEqual(moved.find((item) => item.id === 200), target)
})

test('B: client identity does not depend on day time or pair', () => {
  const source = placement({ clientId: 'stable-X' })
  const changed = { ...source, day: 4, startTime: '13:20', endTime: '15:05', canonicalPairIndex: 3 }
  assert.equal(placementIdentity(source), 'client:stable-X')
  assert.equal(placementIdentity(changed), 'client:stable-X')
})

test('C: legacy weekTemplate migrates once into independent placements', () => {
  const placements = placementsFromLegacyWeekTemplate([[{
    day: 0,
    slot: 2,
    isSelected: true,
    placementMode: 'free',
    startTime: '12:30',
    endTime: '13:15'
  }]])
  assert.equal(placements.length, 1)
  assert.equal(placements[0].storageSlotIndex, 0)
  assert.equal(placements[0].canonicalPairIndex, null)
  assert.match(placementIdentity(placements[0]), /^client:/)
})

test('storage allocator supports six placements per day and rejects a seventh', () => {
  const six = Array.from({ length: 6 }, (_, index) => placement({ clientId: `p${index}`, storageSlotIndex: index }))
  assert.equal(allocateStorageSlotIndex(six, 0), null)
  assert.throws(() => assignStorageSlotIndexes([...six, placement({ clientId: 'p6' })]), /не более 6/)
})

test('duplicate loaded storage coordinates keep separate placement identities', () => {
  const first = placement({ id: 101, clientId: null, storageSlotIndex: 0 })
  const second = placement({ id: 102, clientId: null, storageSlotIndex: 0, startTime: '13:00', endTime: '14:00' })
  assert.deepEqual([placementIdentity(first), placementIdentity(second)], ['series-slot:101', 'series-slot:102'])
  assert.equal(assignStorageSlotIndexes([first, second]).find((item) => item.id === 102)?.storageSlotIndex, 1)
})

test('editor uses placements as business state and storage indexes only in save adapters', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')
  assert.match(editor, /useState<SeriesPlacement\[]>\(\[\]\)/)
  assert.match(editor, /modalContext[^\n]*placementIdentity/)
  assert.match(editor, /const slots: SeriesTemplateSlot\[] = assignStorageSlotIndexes\(placements\)/)
  assert.match(editor, /calcPlacedHours\(selectedTemplateSlots/)
  assert.doesNotMatch(editor, /useState<ScheduleSlot\[\]\[]>/)
  assert.doesNotMatch(grid, /weekTemplate/)
  assert.doesNotMatch(grid, /storageSlotIndex/)
})

test('draft persistence keeps placements and stable client ids', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.match(editor, /sessionStorage\.setItem\([\s\S]*?placements,/)
  assert.match(editor, /clientId: existing\?\.clientId \?\? placementDraft\.clientId/)
  assert.match(editor, /placementsFromLegacyWeekTemplate\(draft\.legacyWeekTemplate/)
})

test('manual time change preserves pair anchor and identity and marks override', () => {
  const source = placement({
    id: 1786,
    clientId: null,
    placementMode: 'pair',
    canonicalPairIndex: 2,
    paraNumId: 33,
    paraNum: 3,
    timeOverride: false,
    startTime: '12:00',
    endTime: '13:30'
  })
  const updated = updatePlacementTime(source, { startTime: '11:50', endTime: '13:45' })

  assert.equal(placementIdentity(updated), 'series-slot:1786')
  assert.equal(updated.paraNumId, 33)
  assert.equal(updated.paraNum, 3)
  assert.equal(updated.canonicalPairIndex, 2)
  assert.equal(updated.timeOverride, true)
  assert.equal(updated.startTime, '11:50')
  assert.equal(updated.endTime, '13:45')
})

test('manual time change keeps an anchorless placement anchorless without override', () => {
  const source = placement({ clientId: 'anchorless', startTime: '09:45', endTime: '12:15' })
  const updated = updatePlacementTime(source, { startTime: '10:05', endTime: '12:40' })

  assert.equal(updated.paraNumId, null)
  assert.equal(updated.paraNum, null)
  assert.equal(updated.canonicalPairIndex, null)
  assert.equal(updated.timeOverride, null)
})

test('matching a pair by factual time does not create an anchor', () => {
  const restored = normalizeDraftPlacement({
    clientId: 'exact-time-without-anchor',
    placementMode: 'free',
    day: 0,
    startTime: '12:00',
    endTime: '13:30',
    paraNumId: null,
    paraNum: null,
    canonicalPairIndex: null,
    timeOverride: null
  })

  assert.equal(restored?.paraNumId, null)
  assert.equal(restored?.paraNum, null)
  assert.equal(restored?.canonicalPairIndex, null)
  assert.equal(restored?.timeOverride, null)
})

test('absolute move preserves identity and clears every legacy pair anchor', () => {
  const source = placement({
    id: 1786, clientId: null, placementMode: 'pair', canonicalPairIndex: 2,
    paraNumId: 3, paraNum: 3, timeOverride: false, startTime: '12:00', endTime: '13:30'
  })
  const moved = updateAbsolutePlacement(source, { day: 4, startTime: '13:07', endTime: '14:37' })

  assert.equal(placementIdentity(moved), 'series-slot:1786')
  assert.equal(moved.day, 4)
  assert.equal(moved.startTime, '13:07')
  assert.equal(moved.endTime, '14:37')
  assert.equal(moved.placementMode, 'free')
  assert.equal(moved.canonicalPairIndex, null)
  assert.equal(moved.paraNumId, null)
  assert.equal(moved.paraNum, null)
  assert.equal(moved.timeOverride, null)
})

test('bell guide click copies factual time but creates no pair identity', () => {
  assert.deepEqual(createAbsolutePlacementFromGuide(2, { startTime: '10:40', endTime: '12:10' }), {
    day: 2,
    canonicalPairIndex: null,
    placementMode: 'free',
    startTime: '10:40',
    endTime: '12:10'
  })
})

test('drag and resize accept arbitrary minute values and may cross bell guides', () => {
  const source = placement({ clientId: 'minute-precision', startTime: '10:40', endTime: '12:10' })
  const moved = updateAbsolutePlacement(source, { day: 3, startTime: '10:53', endTime: '12:23' })
  const resized = updateAbsolutePlacement(moved, { day: 3, startTime: moved.startTime, endTime: '12:47' })
  assert.deepEqual([resized.day, resized.startTime, resized.endTime], [3, '10:53', '12:47'])
  assert.equal(absoluteIntervalsOverlap(resized.startTime, resized.endTime, '10:40', '12:10'), true)
  assert.equal(absoluteIntervalsOverlap(resized.startTime, resized.endTime, '12:20', '13:50'), true)
})

test('resize snaps to a bell boundary only when it is closer than five minutes', () => {
  const boundaries = [8 * 60 + 30, 10 * 60, 10 * 60 + 15, 11 * 60 + 45]
  assert.equal(snapMinuteToBellBoundary(9 * 60 + 56, boundaries), 10 * 60)
  assert.equal(snapMinuteToBellBoundary(10 * 60 + 4, boundaries), 10 * 60)
  assert.equal(snapMinuteToBellBoundary(9 * 60 + 55, boundaries), 9 * 60 + 55)
  assert.equal(snapMinuteToBellBoundary(10 * 60 + 5, boundaries), 10 * 60 + 5)
})

test('drag snaps the nearest interval edge and preserves lesson duration', () => {
  const boundaries = [8 * 60 + 30, 10 * 60, 10 * 60 + 15, 11 * 60 + 45]
  assert.deepEqual(snapIntervalToBellBoundary(8 * 60 + 27, 9 * 60 + 57, boundaries), {
    startMinute: 8 * 60 + 30,
    endMinute: 10 * 60
  })
  assert.deepEqual(snapIntervalToBellBoundary(8 * 60 + 34, 10 * 60 + 4, boundaries), {
    startMinute: 8 * 60 + 30,
    endMinute: 10 * 60
  })
  assert.deepEqual(snapIntervalToBellBoundary(8 * 60 + 25, 9 * 60 + 55, boundaries), {
    startMinute: 8 * 60 + 25,
    endMinute: 9 * 60 + 55
  })
})

test('occupancy overlap uses half-open factual intervals', () => {
  assert.equal(absoluteIntervalsOverlap('10:00', '11:00', '10:59', '12:00'), true)
  assert.equal(absoluteIntervalsOverlap('10:00', '11:00', '11:00', '12:00'), false)
})

test('series editor allows factual time editing regardless of legacy placement mode', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.doesNotMatch(editor, /disabled=\{placementDraft\.placementMode !== 'free'\}/)
  assert.match(editor, /updatePlacementTime\(current, \{ startTime:/)
  assert.match(editor, /updatePlacementTime\(current, \{ endTime:/)
})
