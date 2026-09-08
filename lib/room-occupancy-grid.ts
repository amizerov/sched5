export type CapacityColumn = {
  name: string
  capacity: number | null
}

export function sortRoomColumnsByCapacity<T extends CapacityColumn>(columns: readonly T[]): T[] {
  return [...columns].sort((left, right) => {
    if (left.capacity == null && right.capacity == null) return left.name.localeCompare(right.name, 'ru', { numeric: true })
    if (left.capacity == null) return 1
    if (right.capacity == null) return -1
    return right.capacity - left.capacity || left.name.localeCompare(right.name, 'ru', { numeric: true })
  })
}
