export type PairOccupancySlot = {
  day: number
  slot: number
  paraNum?: number | null
}

export function getPairIndex(slot: PairOccupancySlot): number {
  const paraNum = Number(slot.paraNum)
  if (Number.isInteger(paraNum) && paraNum >= 1) return paraNum - 1
  return Number(slot.slot)
}

export function occupiesPair(slot: PairOccupancySlot, day: number, pairIndex: number): boolean {
  return Number(slot.day) === day && getPairIndex(slot) === pairIndex
}
