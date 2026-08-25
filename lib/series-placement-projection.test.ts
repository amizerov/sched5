import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { buildSelectedPlacements, selectPlacementsForPairCell, type PairTimeInterval } from './series-placement-projection.ts'
import type { SeriesPlacement } from './series-placement-state.ts'

const standardPairs: PairTimeInterval[] = [
  { startTime: '08:30', endTime: '10:00' },
  { startTime: '10:15', endTime: '11:45' },
  { startTime: '12:00', endTime: '13:30' },
  { startTime: '14:15', endTime: '15:45' }
]

function source(patch: Partial<SeriesPlacement>): SeriesPlacement {
  return {
    id: null, clientId: 'placement-X', placementMode: 'free', day: 0,
    storageSlotIndex: 0, canonicalPairIndex: null, paraNumId: null, paraNum: null,
    bellSchemaId: null,
    timeOverride: null,
    startTime: '12:00', endTime: '13:30', auditoriya: '', roomId: null,
    startWeek: 1, endWeek: 18, skipWeeks: 0, comment: '', ...patch
  }
}

function projectedRows(placement: ReturnType<typeof buildSelectedPlacements>[number]): number[] {
  return standardPairs.flatMap((pair, pairIndex) => (
    selectPlacementsForPairCell([placement], 0, pairIndex, pair).length ? [pairIndex] : []
  ))
}

test('A: free placement uses factual time instead of storage slot in pair view', () => {
  const [placement] = buildSelectedPlacements([source({ storageSlotIndex: 0 })])
  assert.equal(placement.canonicalPairIndex, null)
  assert.deepEqual(projectedRows(placement), [2])
})

test('B and E: two projected fragments retain one source identity', () => {
  const [placement] = buildSelectedPlacements([source({ startTime: '12:30', endTime: '15:00' })])
  const third = selectPlacementsForPairCell([placement], 0, 2, standardPairs[2])
  const fourth = selectPlacementsForPairCell([placement], 0, 3, standardPairs[3])
  assert.equal(third[0].identity, 'client:placement-X')
  assert.equal(fourth[0].identity, 'client:placement-X')
})

test('C: pair placement uses canonicalPairIndex independently of factual time', () => {
  const [placement] = buildSelectedPlacements([source({ placementMode: 'pair', canonicalPairIndex: 0 })])
  assert.deepEqual(projectedRows(placement), [0])
})

test('D: projections do not mutate placement state', () => {
  const placements = [source({})]
  const before = structuredClone(placements)
  projectedRows(buildSelectedPlacements(placements)[0])
  assert.deepEqual(placements, before)
})

test('F: free placement between pairs stays in state without pair fragments', () => {
  const placements = [source({ startTime: '13:40', endTime: '14:05' })]
  assert.deepEqual(projectedRows(buildSelectedPlacements(placements)[0]), [])
  assert.equal(placements.length, 1)
})

test('pair renderer edits and deletes fragments by source identity', () => {
  const grid = readFileSync('app/schedule/series/components/ScheduleGrid.tsx', 'utf8')
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.match(grid, /onEditPlacement\(placement\.identity\)/)
  assert.match(grid, /onDeletePlacement\(placement\.identity\)/)
  assert.match(editor, /buildSelectedPlacements\(placements\)/)
  assert.doesNotMatch(editor, /buildSelectedPlacements\(weekTemplate\)/)
})
