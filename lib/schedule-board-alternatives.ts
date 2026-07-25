export type BoardAlternativeSlot = {
  pairNumber: number
  startTime: string
  endTime: string
}

export type BoardAlternativeTarget = BoardAlternativeSlot & {
  dayOfWeek: number
}

export type BoardRoomCandidate = {
  id: number
  label: string
  value: string
  capacity?: number | null
  buildingName?: string | null
  buildingShort?: string | null
}

export const DEFAULT_BOARD_TIME_SLOTS: BoardAlternativeSlot[] = [
  { pairNumber: 1, startTime: '08:30', endTime: '10:00' },
  { pairNumber: 2, startTime: '10:15', endTime: '11:45' },
  { pairNumber: 3, startTime: '12:00', endTime: '13:30' },
  { pairNumber: 4, startTime: '14:15', endTime: '15:45' },
  { pairNumber: 5, startTime: '16:00', endTime: '17:30' },
  { pairNumber: 6, startTime: '17:45', endTime: '19:15' }
]

const SHORT_DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function validTime(value: unknown): string | null {
  const text = String(value ?? '').trim()
  return /^\d{2}:\d{2}$/.test(text) ? text : null
}

export function normalizeBoardAlternativeSlots(
  values: BoardAlternativeSlot[] | null | undefined
): BoardAlternativeSlot[] {
  const normalized = (values ?? []).flatMap((value) => {
    const pairNumber = positiveInteger(value?.pairNumber)
    const startTime = validTime(value?.startTime)
    const endTime = validTime(value?.endTime)
    return pairNumber && startTime && endTime
      ? [{ pairNumber, startTime, endTime }]
      : []
  })

  const unique = Array.from(new Map(
    normalized.map((slot) => [slot.pairNumber, slot])
  ).values()).sort((left, right) => left.pairNumber - right.pairNumber)

  return unique.length ? unique : DEFAULT_BOARD_TIME_SLOTS
}

export function nearestBoardTimeTargets({
  slots,
  requested,
  source,
  limit = 8
}: {
  slots: BoardAlternativeSlot[]
  requested: BoardAlternativeTarget
  source?: Pick<BoardAlternativeTarget, 'dayOfWeek' | 'pairNumber'> | null
  limit?: number
}): BoardAlternativeTarget[] {
  const normalizedSlots = normalizeBoardAlternativeSlots(slots)
  const requestedSlotIndex = Math.max(
    0,
    normalizedSlots.findIndex((slot) => slot.pairNumber === requested.pairNumber)
  )
  const requestedIndex = requested.dayOfWeek * normalizedSlots.length + requestedSlotIndex

  return Array.from({ length: 6 }, (_, dayOfWeek) =>
    normalizedSlots.map((slot, slotIndex) => ({
      ...slot,
      dayOfWeek,
      distance: Math.abs(
        dayOfWeek * normalizedSlots.length + slotIndex - requestedIndex
      )
    }))
  )
    .flat()
    .filter((candidate) => (
      !(candidate.dayOfWeek === requested.dayOfWeek
        && candidate.pairNumber === requested.pairNumber)
      && !(source
        && candidate.dayOfWeek === source.dayOfWeek
        && candidate.pairNumber === source.pairNumber)
    ))
    .sort((left, right) => (
      left.distance - right.distance
      || left.dayOfWeek - right.dayOfWeek
      || left.pairNumber - right.pairNumber
    ))
    .slice(0, Math.max(0, Math.trunc(limit)))
    .map(({ distance: _distance, ...candidate }) => candidate)
}

export function formatBoardTimeAlternative(target: BoardAlternativeTarget): string {
  const day = SHORT_DAY_NAMES[target.dayOfWeek] ?? `День ${target.dayOfWeek + 1}`
  return `${day}, ${target.pairNumber} пара (${target.startTime}–${target.endTime})`
}

export function rankBoardRoomCandidates({
  rooms,
  excludedRoomId,
  listenerCount,
  preferredBuilding,
  limit = 8
}: {
  rooms: BoardRoomCandidate[]
  excludedRoomId?: number | null
  listenerCount?: number | null
  preferredBuilding?: string | null
  limit?: number
}): BoardRoomCandidate[] {
  const normalizedListenerCount = positiveInteger(listenerCount)
  const normalizedBuilding = String(preferredBuilding ?? '').trim().toLocaleLowerCase('ru')

  return rooms
    .filter((room) => {
      const roomId = positiveInteger(room.id)
      if (!roomId || roomId === excludedRoomId) return false
      const capacity = positiveInteger(room.capacity)
      return normalizedListenerCount == null || capacity == null || capacity >= normalizedListenerCount
    })
    .sort((left, right) => {
      const leftBuilding = String(left.buildingShort ?? left.buildingName ?? '').trim().toLocaleLowerCase('ru')
      const rightBuilding = String(right.buildingShort ?? right.buildingName ?? '').trim().toLocaleLowerCase('ru')
      const leftPreferred = normalizedBuilding && leftBuilding === normalizedBuilding ? 0 : 1
      const rightPreferred = normalizedBuilding && rightBuilding === normalizedBuilding ? 0 : 1
      const leftCapacity = positiveInteger(left.capacity) ?? Number.MAX_SAFE_INTEGER
      const rightCapacity = positiveInteger(right.capacity) ?? Number.MAX_SAFE_INTEGER
      return leftPreferred - rightPreferred
        || leftCapacity - rightCapacity
        || left.label.localeCompare(right.label, 'ru', { numeric: true })
    })
    .slice(0, Math.max(0, Math.trunc(limit)))
}
