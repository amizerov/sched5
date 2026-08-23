import { normalizeSeriesPlacementMode, type SeriesPlacementMode } from './series-placement-mode'

export type SeriesSlotPairIdentity = {
  paraNumId: number | null
  paraNum: number | null
}

function technicalPairNumber(value: unknown): number | null {
  const slot = Number(value)
  return Number.isInteger(slot) && slot >= 0 ? slot + 1 : null
}

export function resolveScheduleParaNumForPlacement(args: {
  placementMode: SeriesPlacementMode | null | undefined
  canonicalPairNumber?: unknown
  technicalSlot: unknown
}): number | null {
  const placementMode = normalizeSeriesPlacementMode(args.placementMode)
  if (placementMode === 'free') return null

  const requestedPairNumber = Number(args.canonicalPairNumber)
  const paraNum = Number.isSafeInteger(requestedPairNumber) && requestedPairNumber > 0
    ? requestedPairNumber
    : technicalPairNumber(args.technicalSlot)
  if (placementMode === 'pair' && paraNum == null) {
    throw new Error('Для размещения по паре не определена каноническая пара')
  }

  return paraNum ?? 1
}

export function resolveSeriesSlotPairIdentity(args: {
  placementMode: SeriesPlacementMode | null | undefined
  paraNumId: unknown
  canonicalPairNumber?: unknown
  technicalSlot: unknown
}): SeriesSlotPairIdentity {
  const placementMode = normalizeSeriesPlacementMode(args.placementMode)
  if (placementMode === 'free') {
    return { paraNumId: null, paraNum: null }
  }

  const paraNum = resolveScheduleParaNumForPlacement({
    placementMode,
    canonicalPairNumber: args.canonicalPairNumber,
    technicalSlot: args.technicalSlot
  })
  const requestedParaNumId = Number(args.paraNumId)
  const hasRequestedParaNumId = Number.isSafeInteger(requestedParaNumId) && requestedParaNumId > 0

  if (placementMode === 'pair' && !hasRequestedParaNumId) {
    throw new Error('Для размещения по паре не определён идентификатор канонической пары')
  }

  const paraNumId = hasRequestedParaNumId ? requestedParaNumId : paraNum

  return { paraNumId, paraNum }
}
