import { normalizeSeriesPlacementMode, type SeriesPlacementMode } from './series-placement-mode'
import { durationToAcademicHours } from './academic-hours'

export const MAX_STORAGE_PLACEMENTS_PER_DAY = 6

export type SeriesPlacement = {
  id: number | null
  clientId: string | null
  /** Legacy persistence compatibility; it is not the placement's business type. */
  placementMode: SeriesPlacementMode | null
  day: number
  storageSlotIndex: number | null
  canonicalPairIndex: number | null
  paraNumId: number | null
  paraNum: number | null
  /** Scheme against which the optional pair label was classified. */
  bellSchemaId: number | null
  timeOverride: boolean | null
  startTime: string
  endTime: string
  /** Pedagogical workload per occurrence; independent of wall-clock duration. */
  academicHours: number
  auditoriya: string
  roomId: number | null
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
  comment: string
}

export type PlacementPairTime = {
  paraNumId?: number | null
  number?: number | null
  startTime: string
  endTime: string
}

export type AbsolutePlacementInput = {
  day: number
  canonicalPairIndex: number | null
  placementMode: 'pair' | 'free'
  paraNumId: number | null
  paraNum: number | null
  bellSchemaId: number | null
  startTime: string
  endTime: string
}

export function createAbsolutePlacementFromGuide(
  day: number,
  guide: PlacementPairTime,
  bellSchemaId: number | null,
  canonicalPairIndex: number
): AbsolutePlacementInput {
  return {
    day,
    canonicalPairIndex,
    placementMode: 'pair',
    paraNumId: guide.paraNumId ?? null,
    paraNum: guide.number ?? null,
    bellSchemaId,
    startTime: guide.startTime,
    endTime: guide.endTime
  }
}

export type PairIntervalResolution = {
  kind: 'exact' | 'contained' | 'free'
  paraNumId: number | null
  paraNum: number | null
  canonicalPairIndex: number | null
}

const FREE_PAIR_RESOLUTION: PairIntervalResolution = {
  kind: 'free',
  paraNumId: null,
  paraNum: null,
  canonicalPairIndex: null
}

/** Classifies an actual interval without changing or rounding that interval. */
export function resolvePairForInterval(
  startTime: string,
  endTime: string,
  timeSlots: PlacementPairTime[]
): PairIntervalResolution {
  if (!startTime || !endTime || startTime >= endTime) return FREE_PAIR_RESOLUTION

  const exactIndex = timeSlots.findIndex((slot) => slot.startTime === startTime && slot.endTime === endTime)
  if (exactIndex >= 0) {
    const slot = timeSlots[exactIndex]
    return {
      kind: 'exact',
      paraNumId: slot.paraNumId ?? null,
      paraNum: slot.number ?? null,
      canonicalPairIndex: exactIndex
    }
  }

  const contained = timeSlots
    .map((slot, index) => ({ slot, index }))
    .filter(({ slot }) => startTime >= slot.startTime && endTime <= slot.endTime)
  if (contained.length !== 1) return FREE_PAIR_RESOLUTION

  return {
    kind: 'contained',
    paraNumId: contained[0].slot.paraNumId ?? null,
    paraNum: contained[0].slot.number ?? null,
    canonicalPairIndex: contained[0].index
  }
}

export function absoluteIntervalsOverlap(
  leftStart: string,
  leftEnd: string,
  rightStart: string,
  rightEnd: string
): boolean {
  return leftStart < rightEnd && rightStart < leftEnd
}

export function snapMinuteToBellBoundary(
  minute: number,
  boundaries: number[],
  thresholdMinutes = 5
): number {
  if (!Number.isFinite(minute) || thresholdMinutes <= 0) return minute
  let result = minute
  let nearestDistance = thresholdMinutes
  for (const boundary of boundaries) {
    if (!Number.isFinite(boundary)) continue
    const distance = Math.abs(boundary - minute)
    if (distance < nearestDistance) {
      result = boundary
      nearestDistance = distance
    }
  }
  return result
}

export function snapIntervalToBellBoundary(
  startMinute: number,
  endMinute: number,
  boundaries: number[],
  thresholdMinutes = 5
): { startMinute: number; endMinute: number } {
  if (!Number.isFinite(startMinute) || !Number.isFinite(endMinute) || thresholdMinutes <= 0) {
    return { startMinute, endMinute }
  }
  let bestDelta = 0
  let nearestDistance = thresholdMinutes
  for (const edge of [startMinute, endMinute]) {
    for (const boundary of boundaries) {
      if (!Number.isFinite(boundary)) continue
      const delta = boundary - edge
      const distance = Math.abs(delta)
      if (distance < nearestDistance) {
        bestDelta = delta
        nearestDistance = distance
      }
    }
  }
  return {
    startMinute: startMinute + bestDelta,
    endMinute: endMinute + bestDelta
  }
}

type PlacementWithTimeSemantics = Pick<
  SeriesPlacement,
  'paraNumId' | 'paraNum' | 'timeOverride' | 'startTime' | 'endTime'
>

export function hasPlacementPairAnchor(
  placement: Pick<SeriesPlacement, 'paraNumId' | 'paraNum'>
): boolean {
  return placement.paraNumId != null || placement.paraNum != null
}

export function inferPlacementTimeOverride(
  placement: Pick<SeriesPlacement, 'paraNumId' | 'paraNum' | 'startTime' | 'endTime'>,
  normativePair: Pick<PlacementPairTime, 'startTime' | 'endTime'> | null | undefined
): boolean | null {
  if (!hasPlacementPairAnchor(placement) || !normativePair) return null
  return placement.startTime !== normativePair.startTime || placement.endTime !== normativePair.endTime
}

export function updatePlacementTime<T extends PlacementWithTimeSemantics>(
  placement: T,
  patch: Partial<Pick<T, 'startTime' | 'endTime'>>
): T {
  return {
    ...placement,
    ...patch,
    timeOverride: hasPlacementPairAnchor(placement) ? true : null
  }
}

/**
 * Converts a placement edited on the absolute timeline to the canonical form.
 * Pair-related columns are retained only for reading legacy rows; a new or
 * manually moved placement is defined exclusively by its factual interval.
 */
export function updateAbsolutePlacement(
  placement: SeriesPlacement,
  patch: Pick<SeriesPlacement, 'day' | 'startTime' | 'endTime'>,
  timeSlots: PlacementPairTime[],
  selectedBellSchemaId: number | null
): SeriesPlacement {
  const resolution = resolvePairForInterval(patch.startTime, patch.endTime, timeSlots)
  const isPair = resolution.kind !== 'free'
  return {
    ...placement,
    ...patch,
    placementMode: isPair ? 'pair' : 'free',
    canonicalPairIndex: resolution.canonicalPairIndex,
    paraNumId: resolution.paraNumId,
    paraNum: resolution.paraNum,
    bellSchemaId: isPair ? selectedBellSchemaId : null,
    timeOverride: null
  }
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

export type PlacementDraftCapacityResult =
  | {
      allowed: true
      existing: SeriesPlacement | null
      storageSlotIndex: number | null
      reason: null
    }
  | {
      allowed: false
      existing: SeriesPlacement | null
      storageSlotIndex: null
      reason: 'missing-placement' | 'day-limit'
    }

/**
 * Resolves CREATE/EDIT day capacity by the placement's stable identity.
 * A new client-side placement may legitimately have no storage index until
 * the final persistence adapter assigns one.
 */
export function resolvePlacementDraftCapacity(
  placements: SeriesPlacement[],
  targetDay: number,
  editingIdentity: string | null
): PlacementDraftCapacityResult {
  const existing = editingIdentity
    ? placements.find((placement) => placementIdentity(placement) === editingIdentity) ?? null
    : null

  if (editingIdentity && !existing) {
    return { allowed: false, existing: null, storageSlotIndex: null, reason: 'missing-placement' }
  }

  const placementsOnTargetDay = placements.filter((placement) => (
    placement.day === targetDay
    && (!editingIdentity || placementIdentity(placement) !== editingIdentity)
  )).length
  if (placementsOnTargetDay >= MAX_STORAGE_PLACEMENTS_PER_DAY) {
    return { allowed: false, existing, storageSlotIndex: null, reason: 'day-limit' }
  }

  if (!existing || existing.day === targetDay) {
    return {
      allowed: true,
      existing,
      storageSlotIndex: existing?.storageSlotIndex ?? null,
      reason: null
    }
  }

  const storageSlotIndex = allocateStorageSlotIndex(
    placements,
    targetDay,
    editingIdentity,
    existing.storageSlotIndex
  )
  return storageSlotIndex == null
    ? { allowed: false, existing, storageSlotIndex: null, reason: 'day-limit' }
    : { allowed: true, existing, storageSlotIndex, reason: null }
}

export function replacePlacementByIdentity(
  placements: SeriesPlacement[],
  identity: string,
  replacement: SeriesPlacement
): SeriesPlacement[] {
  const index = placements.findIndex((placement) => placementIdentity(placement) === identity)
  if (index < 0) throw new Error('Редактируемое размещение больше не существует')
  return placements.map((placement, placementIndex) => placementIndex === index ? replacement : placement)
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
  const paraNumIdValue = source.paraNumId == null ? null : Number(source.paraNumId)
  const paraNumValue = source.paraNum == null ? null : Number(source.paraNum)
  const paraNumId = Number.isSafeInteger(paraNumIdValue) && Number(paraNumIdValue) > 0 ? paraNumIdValue : null
  const paraNum = Number.isSafeInteger(paraNumValue) && Number(paraNumValue) > 0 ? paraNumValue : null
  const bellSchemaIdValue = source.bellSchemaId == null ? null : Number(source.bellSchemaId)
  const bellSchemaId = Number.isSafeInteger(bellSchemaIdValue) && Number(bellSchemaIdValue) > 0 ? bellSchemaIdValue : null
  const pairValue = source.canonicalPairIndex == null ? NaN : Number(source.canonicalPairIndex)
  const hasPairAnchor = paraNumId != null || paraNum != null || placementMode === 'pair'
  const canonicalPairIndex = hasPairAnchor && Number.isInteger(pairValue) && pairValue >= 0
    ? pairValue
    : null
  const timeOverride = hasPairAnchor && typeof source.timeOverride === 'boolean'
    ? source.timeOverride
    : null
  const startTime = String(source.startTime ?? '').slice(0, 5)
  const endTime = String(source.endTime ?? '').slice(0, 5)
  const [startHour, startMinute] = startTime.split(':').map(Number)
  const [endHour, endMinute] = endTime.split(':').map(Number)
  const inferredAcademicHours = durationToAcademicHours(
    (endHour * 60 + endMinute) - (startHour * 60 + startMinute)
  ) || 2
  const academicHoursValue = Number(source.academicHours)
  const academicHours = Number.isFinite(academicHoursValue) && academicHoursValue > 0
    ? academicHoursValue
    : inferredAcademicHours

  return {
    id: normalizedId,
    clientId,
    placementMode,
    day,
    storageSlotIndex,
    canonicalPairIndex,
    paraNumId,
    paraNum,
    bellSchemaId,
    timeOverride,
    startTime,
    endTime,
    academicHours,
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
