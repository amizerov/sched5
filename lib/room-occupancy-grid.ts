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

export type ParityLesson = {
  id: number
  startTime: string
  endTime: string
  weekParity: number
}

export type RoomOccupancyDisplayBlock<T extends ParityLesson> = {
  key: string
  layoutId: number
  startTime: string
  endTime: string
  lessons: T[]
}

export function groupLessonsForParityDisplay<T extends ParityLesson>(lessons: readonly T[]): RoomOccupancyDisplayBlock<T>[] {
  const intervals = new Map<string, T[]>()
  for (const lesson of lessons) {
    const key = `${lesson.startTime}\u001f${lesson.endTime}`
    intervals.set(key, [...(intervals.get(key) ?? []), lesson])
  }

  const blocks: RoomOccupancyDisplayBlock<T>[] = []
  for (const [intervalKey, intervalLessons] of intervals) {
    const [startTime, endTime] = intervalKey.split('\u001f')
    const upper = intervalLessons.filter((lesson) => lesson.weekParity === 1).sort((left, right) => left.id - right.id)
    const lower = intervalLessons.filter((lesson) => lesson.weekParity === 2).sort((left, right) => left.id - right.id)
    const regular = intervalLessons.filter((lesson) => lesson.weekParity !== 1 && lesson.weekParity !== 2)

    for (const lesson of regular) {
      blocks.push({ key: `regular:${lesson.id}`, layoutId: lesson.id, startTime, endTime, lessons: [lesson] })
    }
    for (let index = 0; index < Math.max(upper.length, lower.length); index += 1) {
      const paired = [upper[index], lower[index]].filter((lesson): lesson is T => Boolean(lesson))
      blocks.push({ key: `parity:${intervalKey}:${index}`, layoutId: paired[0].id, startTime, endTime, lessons: paired })
    }
  }

  return blocks.sort((left, right) => left.startTime.localeCompare(right.startTime) || left.endTime.localeCompare(right.endTime) || left.layoutId - right.layoutId)
}
