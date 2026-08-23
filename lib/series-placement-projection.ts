import {
  normalizeSeriesPlacementMode,
  type SeriesPlacementMode
} from './series-placement-mode'

export type PairTimeInterval = {
  startTime: string
  endTime: string
}

export type PlacementStateSlot = {
  id?: number | null
  day: number
  slot: number
  isSelected: boolean
  placementMode?: SeriesPlacementMode | null
  startTime?: string
  endTime?: string
  auditoriya?: string
  roomId?: number | null
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
  comment?: string
}

export type SelectedPlacement = {
  sourceDay: number
  sourceSlot: number
  id: number | null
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
  weekTemplate: PlacementStateSlot[][]
): SelectedPlacement[] {
  return weekTemplate.flatMap((daySlots, sourceDay) => (
    daySlots.flatMap((slot, sourceSlot) => {
      if (!slot.isSelected) return []

      const placementMode = normalizeSeriesPlacementMode(slot.placementMode)
      return [{
        sourceDay,
        sourceSlot,
        id: slot.id ?? null,
        placementMode,
        canonicalPairIndex: placementMode === 'pair' && Number.isInteger(slot.slot)
          ? slot.slot
          : null,
        startTime: slot.startTime,
        endTime: slot.endTime,
        auditoriya: slot.auditoriya,
        roomId: slot.roomId ?? null,
        startWeek: slot.startWeek ?? null,
        endWeek: slot.endWeek ?? null,
        skipWeeks: slot.skipWeeks ?? null,
        comment: slot.comment ?? ''
      }]
    })
  ))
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

  // Legacy NULL keeps the former technical-cell projection during migration.
  return placement.sourceSlot === pairIndex
}

export function selectPlacementsForPairCell(
  placements: SelectedPlacement[],
  day: number,
  pairIndex: number,
  pair: PairTimeInterval
): SelectedPlacement[] {
  return placements.filter((placement) => (
    placement.sourceDay === day
    && placementProjectsToPair(placement, pairIndex, pair)
  ))
}
