export type PairOccupancySlot = {
  day: number
  slot?: number
  paraNum?: number | null
  startTime?: string
  endTime?: string
}

export type PairTimeRange = {
  startTime: string
  endTime: string
}

function timeToMinutes(value: unknown): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? '').trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return null
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null
  return hours * 60 + minutes
}

export function getPairIndex(slot: PairOccupancySlot): number {
  const paraNum = Number(slot.paraNum)
  if (Number.isInteger(paraNum) && paraNum >= 1) return paraNum - 1
  return Number(slot.slot)
}

export function occupiesPair(
  slot: PairOccupancySlot,
  day: number,
  pairIndex: number,
  pair: PairTimeRange
): boolean {
  if (Number(slot.day) !== day) return false

  const occupancyStart = timeToMinutes(slot.startTime)
  const occupancyEnd = timeToMinutes(slot.endTime)
  const pairStart = timeToMinutes(pair.startTime)
  const pairEnd = timeToMinutes(pair.endTime)

  if (
    occupancyStart != null
    && occupancyEnd != null
    && pairStart != null
    && pairEnd != null
    && occupancyEnd > occupancyStart
    && pairEnd > pairStart
  ) {
    return occupancyStart < pairEnd && occupancyEnd > pairStart
  }

  // Legacy rows without a usable factual interval retain their old projection.
  return getPairIndex(slot) === pairIndex
}
