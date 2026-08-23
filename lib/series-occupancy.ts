export interface OccupancySourceIdentity {
  sourceSlotId: number
  seriesId: number
  seriesName: string
  day: number
  startTime: string
  endTime: string
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number | null
}

export interface TeacherOccupancySource extends OccupancySourceIdentity {
  prepodId: number
}

export interface RoomOccupancySource extends OccupancySourceIdentity {
  roomId: number
  roomName: string
  roomNumber: string
}

export interface ListenerOccupancySource extends OccupancySourceIdentity {
  busyStudentCount: number
  selectedStudentCount: number
  studentIds: number[]
}

export interface OccupancyInterval extends OccupancySourceIdentity {
  teacher: {
    occupied: true
    matchingTeacherIds: number[]
  } | null
  listeners: {
    occupiedCount: number
    selectedCount: number
    studentIds: number[]
  } | null
  room: {
    occupied: true
    roomId: number
    roomName: string
    roomNumber: string
  } | null
}

interface MutableOccupancy extends OccupancySourceIdentity {
  teacherIds: Set<number>
  listenerIds: Set<number>
  listenerOccupiedCount: number
  listenerSelectedCount: number
  hasListeners: boolean
  room: OccupancyInterval['room']
}

function assertSameIdentity(current: OccupancySourceIdentity, source: OccupancySourceIdentity): void {
  const fields: Array<keyof OccupancySourceIdentity> = [
    'seriesId',
    'seriesName',
    'day',
    'startTime',
    'endTime',
    'startWeek',
    'endWeek',
    'skipWeeks'
  ]
  const mismatch = fields.find((field) => current[field] !== source[field])
  if (mismatch) {
    throw new Error(`Occupancy sourceSlotId=${source.sourceSlotId} has inconsistent ${mismatch}`)
  }
}

function getOrCreate(
  intervals: Map<number, MutableOccupancy>,
  source: OccupancySourceIdentity
): MutableOccupancy {
  if (!Number.isSafeInteger(source.sourceSlotId) || source.sourceSlotId <= 0) {
    throw new Error('Occupancy sourceSlotId must be a positive integer')
  }

  const current = intervals.get(source.sourceSlotId)
  if (current) {
    assertSameIdentity(current, source)
    return current
  }

  const created: MutableOccupancy = {
    sourceSlotId: source.sourceSlotId,
    seriesId: source.seriesId,
    seriesName: source.seriesName,
    day: source.day,
    startTime: source.startTime,
    endTime: source.endTime,
    startWeek: source.startWeek,
    endWeek: source.endWeek,
    skipWeeks: source.skipWeeks,
    teacherIds: new Set<number>(),
    listenerIds: new Set<number>(),
    listenerOccupiedCount: 0,
    listenerSelectedCount: 0,
    hasListeners: false,
    room: null
  }
  intervals.set(source.sourceSlotId, created)
  return created
}

export function normalizeSeriesOccupancy(input: {
  teachers: TeacherOccupancySource[]
  rooms: RoomOccupancySource[]
  listeners: ListenerOccupancySource[]
}): OccupancyInterval[] {
  const intervals = new Map<number, MutableOccupancy>()

  for (const source of input.teachers) {
    const interval = getOrCreate(intervals, source)
    if (Number.isSafeInteger(source.prepodId) && source.prepodId > 0) {
      interval.teacherIds.add(source.prepodId)
    }
  }

  for (const source of input.rooms) {
    const interval = getOrCreate(intervals, source)
    if (interval.room && interval.room.roomId !== source.roomId) {
      throw new Error(`Occupancy sourceSlotId=${source.sourceSlotId} has inconsistent roomId`)
    }
    interval.room = {
      occupied: true,
      roomId: source.roomId,
      roomName: source.roomName,
      roomNumber: source.roomNumber
    }
  }

  for (const source of input.listeners) {
    const interval = getOrCreate(intervals, source)
    interval.hasListeners = true
    interval.listenerOccupiedCount = Math.max(interval.listenerOccupiedCount, source.busyStudentCount)
    interval.listenerSelectedCount = Math.max(interval.listenerSelectedCount, source.selectedStudentCount)
    for (const studentId of source.studentIds) {
      if (Number.isSafeInteger(studentId) && studentId > 0) interval.listenerIds.add(studentId)
    }
  }

  return Array.from(intervals.values())
    .map((interval): OccupancyInterval => {
      const studentIds = Array.from(interval.listenerIds).sort((left, right) => left - right)
      return {
        sourceSlotId: interval.sourceSlotId,
        seriesId: interval.seriesId,
        seriesName: interval.seriesName,
        day: interval.day,
        startTime: interval.startTime,
        endTime: interval.endTime,
        startWeek: interval.startWeek,
        endWeek: interval.endWeek,
        skipWeeks: interval.skipWeeks,
        teacher: interval.teacherIds.size > 0
          ? { occupied: true, matchingTeacherIds: Array.from(interval.teacherIds).sort((left, right) => left - right) }
          : null,
        listeners: interval.hasListeners
          ? {
              occupiedCount: Math.max(interval.listenerOccupiedCount, studentIds.length),
              selectedCount: interval.listenerSelectedCount,
              studentIds
            }
          : null,
        room: interval.room
      }
    })
    .sort((left, right) => (
      left.day - right.day
      || left.startTime.localeCompare(right.startTime)
      || left.sourceSlotId - right.sourceSlotId
    ))
}
