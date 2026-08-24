import {
  normalizeSeriesPlacementMode,
  type SeriesPlacementMode
} from './series-placement-mode'
import { placementIdentity, type SeriesPlacement } from './series-placement-state'

export type PairTimeInterval = {
  startTime: string
  endTime: string
}

export type SelectedPlacement = {
  identity: string
  id: number | null
  clientId: string | null
  day: number
  storageSlotIndex: number | null
  placementMode: SeriesPlacementMode | null
  canonicalPairIndex: number | null
  startTime?: string
  endTime?: string
  auditoriya?: string
  roomId: number | null
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  comment: string
}

function timeToMinutes(value: string | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? ''))
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return null
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function intervalsOverlap(
  leftStartTime: string | undefined,
  leftEndTime: string | undefined,
  rightStartTime: string | undefined,
  rightEndTime: string | undefined
): boolean {
  const leftStart = timeToMinutes(leftStartTime)
  const leftEnd = timeToMinutes(leftEndTime)
  const rightStart = timeToMinutes(rightStartTime)
  const rightEnd = timeToMinutes(rightEndTime)

  if (leftStart == null || leftEnd == null || rightStart == null || rightEnd == null) return false
  if (leftEnd <= leftStart || rightEnd <= rightStart) return false
  return leftStart < rightEnd && leftEnd > rightStart
}

export function buildSelectedPlacements(
  placements: SeriesPlacement[]
): SelectedPlacement[] {
  return placements.map((placement) => {
      const placementMode = normalizeSeriesPlacementMode(placement.placementMode)
      return {
        identity: placementIdentity(placement),
        id: placement.id,
        clientId: placement.clientId,
        day: placement.day,
        storageSlotIndex: placement.storageSlotIndex,
        placementMode,
        canonicalPairIndex: placementMode === 'free' ? null : placement.canonicalPairIndex,
        startTime: placement.startTime,
        endTime: placement.endTime,
        auditoriya: placement.auditoriya,
        roomId: placement.roomId,
        startWeek: placement.startWeek,
        endWeek: placement.endWeek,
        skipWeeks: placement.skipWeeks,
        comment: placement.comment
      }
  })
}

export function placementProjectsToPair(
  placement: SelectedPlacement,
  pairIndex: number,
  pair: PairTimeInterval
): boolean {
  if (placement.placementMode === 'pair') {
    return placement.canonicalPairIndex === pairIndex
  }

  if (placement.placementMode === 'free') {
    return intervalsOverlap(
      placement.startTime,
      placement.endTime,
      pair.startTime,
      pair.endTime
    )
  }

  // Legacy NULL receives a separate canonical projection while loading.
  return placement.canonicalPairIndex === pairIndex
}

export function selectPlacementsForPairCell(
  placements: SelectedPlacement[],
  day: number,
  pairIndex: number,
  pair: PairTimeInterval
): SelectedPlacement[] {
  return placements.filter((placement) => (
    placement.day === day
    && placementProjectsToPair(placement, pairIndex, pair)
  ))
}
