import { normalizeSeriesPlacementMode, type SeriesPlacementMode } from './series-placement-mode'

export const MAX_STORAGE_PLACEMENTS_PER_DAY = 6

export type SeriesPlacement = {
  id: number | null
  clientId: string | null
  placementMode: SeriesPlacementMode | null
  day: number
  storageSlotIndex: number | null
  canonicalPairIndex: number | null
  paraNumId: number | null
  paraNum: number | null
  startTime: string
  endTime: string
  auditoriya: string
  roomId: number | null
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  comment: string
}

export function createPlacementClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `placement-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function placementIdentity(placement: Pick<SeriesPlacement, 'id' | 'clientId'>): string {
  if (placement.id != null) return `series-slot:${placement.id}`
  if (placement.clientId) return `client:${placement.clientId}`
  throw new Error('Размещение не имеет устойчивой идентичности')
}

export function allocateStorageSlotIndex(
  placements: SeriesPlacement[],
  day: number,
  excludeIdentity?: string | null,
  preferredIndex?: number | null
): number | null {
  const occupied = new Set(placements.flatMap((placement) => {
    if (placement.day !== day) return []
    if (excludeIdentity && placementIdentity(placement) === excludeIdentity) return []
    return placement.storageSlotIndex == null ? [] : [placement.storageSlotIndex]
  }))
  if (preferredIndex != null && preferredIndex >= 0 && preferredIndex < MAX_STORAGE_PLACEMENTS_PER_DAY && !occupied.has(preferredIndex)) {
    return preferredIndex
  }
  for (let index = 0; index < MAX_STORAGE_PLACEMENTS_PER_DAY; index += 1) {
    if (!occupied.has(index)) return index
  }
  return null
}

export function assignStorageSlotIndexes(placements: SeriesPlacement[]): SeriesPlacement[] {
  const assigned: SeriesPlacement[] = []
  for (const placement of placements) {
    const identity = placementIdentity(placement)
    const sameDayIndexIsFree = placement.storageSlotIndex != null
      && placement.storageSlotIndex >= 0
      && placement.storageSlotIndex < MAX_STORAGE_PLACEMENTS_PER_DAY
      && !assigned.some((candidate) => (
        candidate.day === placement.day
        && candidate.storageSlotIndex === placement.storageSlotIndex
      ))
    const storageSlotIndex = sameDayIndexIsFree
      ? placement.storageSlotIndex
      : allocateStorageSlotIndex(assigned, placement.day, identity)
    if (storageSlotIndex == null) {
      throw new Error('На один день пока можно разместить не более 6 занятий')
    }
    assigned.push({ ...placement, storageSlotIndex })
  }
  return assigned
}

export function movePlacementToDay(
  placements: SeriesPlacement[],
  identity: string,
  day: number
): SeriesPlacement[] {
  const source = placements.find((placement) => placementIdentity(placement) === identity)
  if (!source || source.day === day) return placements
  const storageSlotIndex = allocateStorageSlotIndex(placements, day, identity, source.storageSlotIndex)
  if (storageSlotIndex == null) throw new Error('На выбранный день уже размещено 6 занятий')
  return placements.map((placement) => placementIdentity(placement) === identity
    ? { ...placement, day, storageSlotIndex }
    : placement)
}

export function normalizeDraftPlacement(value: unknown): SeriesPlacement | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const source = value as Record<string, unknown>
  const id = Number(source.id)
  const normalizedId = Number.isSafeInteger(id) && id > 0 ? id : null
  const clientId = typeof source.clientId === 'string' && source.clientId.trim()
    ? source.clientId.trim()
    : normalizedId == null ? createPlacementClientId() : null
  const day = Number(source.day)
  if (!Number.isInteger(day) || day < 0 || day > 5) return null
  const placementMode = normalizeSeriesPlacementMode(source.placementMode)
  const rawStorageValue = source.storageSlotIndex ?? source.slot
  const storageValue = rawStorageValue == null ? NaN : Number(rawStorageValue)
  const storageSlotIndex = Number.isInteger(storageValue) && storageValue >= 0 && storageValue < 6
    ? storageValue
    : null
  const pairValue = source.canonicalPairIndex == null ? NaN : Number(source.canonicalPairIndex)
  const canonicalPairIndex = placementMode === 'free'
    ? null
    : Number.isInteger(pairValue) && pairValue >= 0
      ? pairValue
      : null

  return {
    id: normalizedId,
    clientId,
    placementMode,
    day,
    storageSlotIndex,
    canonicalPairIndex,
    paraNumId: source.paraNumId == null ? null : Number(source.paraNumId),
    paraNum: source.paraNum == null ? null : Number(source.paraNum),
    startTime: String(source.startTime ?? '').slice(0, 5),
    endTime: String(source.endTime ?? '').slice(0, 5),
    auditoriya: String(source.auditoriya ?? ''),
    roomId: source.roomId == null ? null : Number(source.roomId),
    startWeek: source.startWeek == null ? null : Number(source.startWeek),
    endWeek: source.endWeek == null ? null : Number(source.endWeek),
    skipWeeks: source.skipWeeks == null ? null : Number(source.skipWeeks),
    comment: String(source.comment ?? '')
  }
}

export function placementsFromLegacyWeekTemplate(value: unknown[][]): SeriesPlacement[] {
  return value.flatMap((daySlots, day) => daySlots.flatMap((slot, storageSlotIndex) => {
    if (!slot || typeof slot !== 'object' || Array.isArray(slot)) return []
    const source = slot as Record<string, unknown>
    if (!source.isSelected) return []
    return [normalizeDraftPlacement({ ...source, day, storageSlotIndex })].filter(
      (placement): placement is SeriesPlacement => placement != null
    )
  }))
}
