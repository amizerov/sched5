import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  allocateStorageSlotIndex,
  assignStorageSlotIndexes,
  movePlacementToDay,
  placementIdentity,
  placementsFromLegacyWeekTemplate,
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
