import type {
  ScheduleBoardAudience,
  ScheduleBoardEvent,
  ScheduleBoardView
} from '@/app/schedule/board/types'

export type ScheduleBoardColumn = {
  key: string
  name: string
  subtitle: string | null
  missing: boolean
  roomId?: number | null
  roomName?: string | null
  audienceId?: number | null
  teacherId?: number | null
}

const MISSING_ROOM_KEY = 'room:missing'
const MISSING_TEACHER_KEY = 'teacher:missing'

function roomKey(event: ScheduleBoardEvent): string {
  if (event.roomId) return `room:${event.roomId}`
  const normalizedName = event.roomName?.trim().toLocaleLowerCase('ru')
  return normalizedName ? `room-name:${normalizedName}` : MISSING_ROOM_KEY
}

function roomCapacityLabel(roomName: string | null): string | null {
  const match = String(roomName ?? '').match(/\((\d+)\s+мест/i)
  return match ? `${match[1]} мест` : null
}

export function eventColumnKeys(event: ScheduleBoardEvent, view: ScheduleBoardView): string[] {
  if (view === 'rooms') return [roomKey(event)]
  if (view === 'teachers') {
    return event.teachers.length
      ? event.teachers.map((teacher) => `teacher:${teacher.id}`)
      : [MISSING_TEACHER_KEY]
  }
  return event.audiences.map((audience) => `audience:${audience.id}`)
}

export function buildScheduleBoardColumns(
  view: ScheduleBoardView,
  audiences: ScheduleBoardAudience[],
  events: ScheduleBoardEvent[]
): ScheduleBoardColumn[] {
  if (view === 'audiences') {
    return audiences.map((audience) => ({
      key: `audience:${audience.id}`,
      name: audience.name,
      subtitle: `${audience.studentCount} студентов`,
      missing: false,
      audienceId: audience.id
    }))
  }

  const columns = new Map<string, ScheduleBoardColumn>()
  for (const event of events) {
    if (view === 'rooms') {
      const key = roomKey(event)
      columns.set(key, {
        key,
        name: event.roomName?.trim() || 'Аудитория не указана',
        subtitle: roomCapacityLabel(event.roomName),
        missing: key === MISSING_ROOM_KEY,
        roomId: event.roomId,
        roomName: event.roomName
      })
      continue
    }

    if (!event.teachers.length) {
      columns.set(MISSING_TEACHER_KEY, {
        key: MISSING_TEACHER_KEY,
        name: 'Преподаватель не указан',
        subtitle: null,
        missing: true,
        teacherId: null
      })
      continue
    }

    for (const teacher of event.teachers) {
      const key = `teacher:${teacher.id}`
      columns.set(key, {
        key,
        name: teacher.name,
        subtitle: 'преподаватель',
        missing: false,
        teacherId: teacher.id
      })
    }
  }

  return Array.from(columns.values()).sort((left, right) => {
    if (left.missing !== right.missing) return left.missing ? 1 : -1
    return left.name.localeCompare(right.name, 'ru', { numeric: true })
  })
}
