export type RoomCapacityRange = {
  minimumCapacity: number
  maximumCapacity: number
}

export function selectMinimumCapacity(nextMinimum: number, currentMaximum: number): RoomCapacityRange {
  return {
    minimumCapacity: nextMinimum,
    maximumCapacity: nextMinimum > 0 && currentMaximum > 0 && nextMinimum > currentMaximum
      ? 0
      : currentMaximum
  }
}

export function selectMaximumCapacity(currentMinimum: number, nextMaximum: number): RoomCapacityRange {
  return {
    minimumCapacity: currentMinimum > 0 && nextMaximum > 0 && currentMinimum > nextMaximum
      ? 0
      : currentMinimum,
    maximumCapacity: nextMaximum
  }
}
