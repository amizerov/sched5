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
  replacePlacementByIdentity,
  resolvePlacementDraftCapacity,
  resolvePairForInterval,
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
    bellSchemaId: null,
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

test('placement modal capacity allows a sixth CREATE and rejects a seventh', () => {
  const friday = Array.from({ length: 5 }, (_, index) => placement({
    clientId: `friday-${index}`,
    day: 4,
    storageSlotIndex: index
  }))

  assert.equal(resolvePlacementDraftCapacity(friday, 4, null).allowed, true)
  assert.deepEqual(resolvePlacementDraftCapacity([
    ...friday,
    placement({ clientId: 'friday-6', day: 4, storageSlotIndex: 5 })
  ], 4, null), {
    allowed: false,
    existing: null,
    storageSlotIndex: null,
    reason: 'day-limit'
  })
})

test('EDIT of the sixth client placement is allowed without a materialized storage index', () => {
  const friday = Array.from({ length: 6 }, (_, index) => placement({
    clientId: `friday-${index}`,
    day: 4,
    storageSlotIndex: index < 5 ? index : null
  }))
  const editingIdentity = placementIdentity(friday[5])
  const result = resolvePlacementDraftCapacity(friday, 4, editingIdentity)

  assert.equal(result.allowed, true)
  assert.equal(result.existing, friday[5])
  assert.equal(result.storageSlotIndex, null)
})

test('weekly and every-other-week EDIT replace the same placement and preserve its id', () => {
  const persisted = placement({
    id: 381,
    clientId: null,
    day: 4,
    storageSlotIndex: 5,
    skipWeeks: 0
  })
  const identity = placementIdentity(persisted)

  assert.equal(resolvePlacementDraftCapacity([persisted], 4, identity).allowed, true)
  const alternating = replacePlacementByIdentity([persisted], identity, { ...persisted, skipWeeks: 1 })
  assert.equal(alternating.length, 1)
  assert.equal(alternating[0].id, 381)
  assert.equal(alternating[0].skipWeeks, 1)

  assert.equal(resolvePlacementDraftCapacity(alternating, 4, identity).allowed, true)
  const weekly = replacePlacementByIdentity(alternating, identity, { ...alternating[0], skipWeeks: 0 })
  assert.equal(weekly.length, 1)
  assert.equal(weekly[0].id, 381)
  assert.equal(weekly[0].skipWeeks, 0)
})

test('time EDIT excludes the current placement and does not append a duplicate', () => {
  const current = placement({ id: 381, clientId: null, day: 4, storageSlotIndex: 5 })
  const other = placement({ id: 382, clientId: null, day: 4, storageSlotIndex: 0, startTime: '12:00', endTime: '13:30' })
  const identity = placementIdentity(current)

  assert.equal(resolvePlacementDraftCapacity([other, current], 4, identity).allowed, true)
  const edited = replacePlacementByIdentity([other, current], identity, {
    ...current,
    startTime: '14:15',
    endTime: '15:45'
  })
  assert.equal(edited.length, 2)
  assert.equal(edited.filter((item) => item.id === 381).length, 1)
  assert.deepEqual(
    edited.find((item) => item.id === 381)?.startTime,
    '14:15'
  )
})

test('moving an EDIT checks the target day after removing it from the source day', () => {
  const source = placement({ id: 381, clientId: null, day: 4, storageSlotIndex: 0 })
  const fiveOnMonday = Array.from({ length: 5 }, (_, index) => placement({
    id: 500 + index,
    clientId: null,
    day: 0,
    storageSlotIndex: index
  }))
  const identity = placementIdentity(source)
  const allowed = resolvePlacementDraftCapacity([source, ...fiveOnMonday], 0, identity)
  assert.equal(allowed.allowed, true)
  assert.equal(allowed.storageSlotIndex, 5)

  const sixthOnMonday = placement({ id: 600, clientId: null, day: 0, storageSlotIndex: 5 })
  assert.equal(
    resolvePlacementDraftCapacity([source, ...fiveOnMonday, sixthOnMonday], 0, identity).allowed,
    false
  )
})

test('resource-conflict wiring excludes the edited slot but keeps conflicts with other slots', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')
  const editActions = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')
  const placementSql = readFileSync('sql/check_schedule_placement.sql', 'utf8')

  assert.match(editor, /excludeSeriesId: isEditMode \? Number\(editSeriesId\) : null/)
  assert.match(grid, /placement\.identity !== identity/)
  assert.match(editActions, /checkPlacement\(\{\s*scheduleId: resolvedScheduleId,/)
  assert.match(placementSql, /schedule\.id <> @schedule_id/)
  assert.doesNotMatch(placementSql, /series_id <> @series_id/)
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

const standardPairs = [
  { paraNumId: 1, number: 1, startTime: '08:30', endTime: '10:00' },
  { paraNumId: 2, number: 2, startTime: '10:15', endTime: '11:45' },
  { paraNumId: 3, number: 3, startTime: '12:00', endTime: '13:30' },
  { paraNumId: 4, number: 4, startTime: '14:15', endTime: '15:45' },
  { paraNumId: 5, number: 5, startTime: '16:00', endTime: '17:30' },
  { paraNumId: 6, number: 6, startTime: '17:45', endTime: '19:15' }
]

test('pair resolver classifies exact contained and free intervals without changing time', () => {
  assert.deepEqual(resolvePairForInterval('08:30', '10:00', standardPairs), { kind: 'exact', paraNumId: 1, paraNum: 1, canonicalPairIndex: 0 })
  assert.deepEqual(resolvePairForInterval('14:15', '15:45', standardPairs), { kind: 'exact', paraNumId: 4, paraNum: 4, canonicalPairIndex: 3 })
  for (const interval of [['08:30', '09:30'], ['08:45', '09:30'], ['09:00', '10:00']] as const) {
    assert.equal(resolvePairForInterval(interval[0], interval[1], standardPairs).kind, 'contained')
  }
  assert.deepEqual(resolvePairForInterval('14:30', '15:30', standardPairs), { kind: 'contained', paraNumId: 4, paraNum: 4, canonicalPairIndex: 3 })
  for (const interval of [['08:20', '09:30'], ['09:30', '10:30'], ['09:50', '10:20'], ['13:40', '16:20'], ['17:30', '18:30']] as const) {
    assert.deepEqual(resolvePairForInterval(interval[0], interval[1], standardPairs), { kind: 'free', paraNumId: null, paraNum: null, canonicalPairIndex: null })
  }
  assert.deepEqual(resolvePairForInterval('08:29', '09:30', standardPairs).kind, 'free')
  assert.deepEqual(resolvePairForInterval('09:00', '10:01', standardPairs).kind, 'free')
})

test('absolute move preserves identity and reclassifies by factual interval', () => {
  const source = placement({
    id: 1786, clientId: null, placementMode: 'pair', canonicalPairIndex: 2,
    paraNumId: 3, paraNum: 3, timeOverride: false, startTime: '12:00', endTime: '13:30'
  })
  const moved = updateAbsolutePlacement(source, { day: 4, startTime: '13:07', endTime: '14:37' }, standardPairs, 7)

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

test('bell guide click copies factual time and pair classification', () => {
  assert.deepEqual(createAbsolutePlacementFromGuide(2, { paraNumId: 22, number: 2, startTime: '10:40', endTime: '12:10' }, 7, 1), {
    day: 2,
    canonicalPairIndex: 1,
    placementMode: 'pair',
    paraNumId: 22,
    paraNum: 2,
    bellSchemaId: 7,
    startTime: '10:40',
    endTime: '12:10'
  })
})

test('drag and resize accept arbitrary minute values and may cross bell guides', () => {
  const source = placement({ clientId: 'minute-precision', startTime: '10:40', endTime: '12:10' })
  const moved = updateAbsolutePlacement(source, { day: 3, startTime: '10:53', endTime: '12:23' }, standardPairs, 7)
  const resized = updateAbsolutePlacement(moved, { day: 3, startTime: moved.startTime, endTime: '12:47' }, standardPairs, 7)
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
