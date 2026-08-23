import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildSelectedPlacements,
  selectPlacementsForPairCell,
  type PairTimeInterval,
  type PlacementStateSlot
} from './series-placement-projection.ts'

const standardPairs: PairTimeInterval[] = [
  { startTime: '08:30', endTime: '10:00' },
  { startTime: '10:15', endTime: '11:45' },
  { startTime: '12:00', endTime: '13:30' },
  { startTime: '14:15', endTime: '15:45' }
]

function templateWith(slot: Partial<PlacementStateSlot>): PlacementStateSlot[][] {
  return [[{
    day: 0,
    slot: 0,
    isSelected: true,
    ...slot
  }]]
}

function projectedRows(placement: ReturnType<typeof buildSelectedPlacements>[number]): number[] {
  return standardPairs.flatMap((pair, pairIndex) => (
    selectPlacementsForPairCell([placement], 0, pairIndex, pair).length > 0
      ? [pairIndex]
      : []
  ))
}

test('A: free placement uses factual time instead of technical slot in pair view', () => {
  const [placement] = buildSelectedPlacements(templateWith({
    placementMode: 'free',
    slot: 0,
    startTime: '12:00',
    endTime: '13:30'
  }))

  assert.equal(placement.canonicalPairIndex, null)
  assert.deepEqual(projectedRows(placement), [2])
})

test('B and E: one free placement projects to two pairs with one source identity', () => {
  const placements = buildSelectedPlacements(templateWith({
    placementMode: 'free',
    slot: 0,
    startTime: '12:30',
    endTime: '15:00'
  }))
  const [placement] = placements
  const thirdPairFragments = selectPlacementsForPairCell([placement], 0, 2, standardPairs[2])
  const fourthPairFragments = selectPlacementsForPairCell([placement], 0, 3, standardPairs[3])

  assert.equal(placements.length, 1)
  assert.equal(thirdPairFragments[0], placement)
  assert.equal(fourthPairFragments[0], placement)
  assert.deepEqual(
    [thirdPairFragments[0], fourthPairFragments[0]].map((fragment) => [fragment.sourceDay, fragment.sourceSlot]),
    [[0, 0], [0, 0]]
  )
})

test('C: pair placement stays in its canonical pair even when factual time differs', () => {
  const [placement] = buildSelectedPlacements(templateWith({
    placementMode: 'pair',
    slot: 0,
    startTime: '12:00',
    endTime: '13:30'
  }))

  assert.equal(placement.canonicalPairIndex, 0)
  assert.deepEqual(projectedRows(placement), [0])
})

test('D: deriving pair fragments does not mutate free placement state', () => {
  const template = templateWith({
    placementMode: 'free',
    startTime: '12:00',
    endTime: '13:30'
  })
  const before = structuredClone(template)
  const placements = buildSelectedPlacements(template)

  projectedRows(placements[0])

  assert.deepEqual(template, before)
  assert.equal(placements[0].placementMode, 'free')
  assert.equal(placements[0].startTime, '12:00')
  assert.equal(placements[0].endTime, '13:30')
})

test('F: free placement between pairs stays in state but has no pair fragments', () => {
  const template = templateWith({
    placementMode: 'free',
    startTime: '13:40',
    endTime: '14:05'
  })
  const [placement] = buildSelectedPlacements(template)

  assert.deepEqual(projectedRows(placement), [])
  assert.equal(placement.startTime, '13:40')
  assert.equal(placement.endTime, '14:05')
  assert.equal(template[0][0].isSelected, true)

  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.match(editor, /const slots: SeriesTemplateSlot\[\] = weekTemplate/)
})

test('pair renderer edits and deletes projected fragments by source identity', () => {
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')

  assert.doesNotMatch(grid, /const slot = weekTemplate\[dayIndex\]\[slotIndex\]/)
  assert.match(grid, /selectPlacementsForPairCell\(selectedPlacements, dayIndex, slotIndex, pair\)/)
  assert.match(grid, /onOpenAuditoriumModal\(placement\.sourceDay, placement\.sourceSlot\)/)
  assert.match(grid, /onToggleSlot\(placement\.sourceDay, placement\.sourceSlot\)/)
})
