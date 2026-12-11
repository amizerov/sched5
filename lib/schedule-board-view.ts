import type {
  ScheduleBoardAudience,
  ScheduleBoardEvent,
  ScheduleBoardStudyGroup,
  ScheduleBoardView
} from '@/app/schedule/board/types'
import type { ScheduleBoardUnassignedItem } from '@/lib/schedule-board-unassigned'

export const SCHEDULE_BOARD_DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']

export function scheduleBoardEventKey(event: Pick<ScheduleBoardEvent,
  'seriesId' | 'seriesSlotId' | 'dayOfWeek' | 'pairNumber' | 'startTime' | 'endTime' |
  'roomId' | 'roomName' | 'startWeek' | 'endWeek' | 'skipWeeks'
>): string {
  return [
    event.seriesId,
    event.seriesSlotId ?? '',
    event.dayOfWeek,
    event.pairNumber,
    event.startTime,
    event.endTime,
    event.roomId ?? event.roomName ?? '',
    event.startWeek ?? '',
    event.endWeek ?? '',
    event.skipWeeks
  ].join('\u001f')
}

export type ScheduleBoardColumn = {
  key: string
  name: string
  subtitle: string | null
  missing: boolean
  roomId?: number | null
  roomName?: string | null
  audienceId?: number | null
  audienceIds?: number[]
  teacherId?: number | null
}

export type ScheduleBoardEventSpan = {
  startColumnKey: string
  columnCount: number
}

const MISSING_ROOM_KEY = 'room:missing'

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
    // A missing teacher is not a shared resource and must not be projected into
    // a teacher lane. The lesson remains visible in the audience and room views.
    return event.teachers.map((teacher) => `teacher:${teacher.id}`)
  }
  return event.studyGroups?.length
    ? event.studyGroups.map((group) => `group:${group.id}`)
    : event.audiences.map((audience) => `audience:${audience.id}`)
}

/** Groups adjacent projections of one lesson into visual horizontal bands. */
export function scheduleBoardEventSpans(
  event: ScheduleBoardEvent,
  view: ScheduleBoardView,
  columns: ScheduleBoardColumn[]
): ScheduleBoardEventSpan[] {
  const eventKeys = new Set(eventColumnKeys(event, view))
  const spans: ScheduleBoardEventSpan[] = []
  let current: ScheduleBoardEventSpan | null = null

  for (const column of columns) {
    if (!eventKeys.has(column.key)) {
      current = null
      continue
    }
    if (current) {
      current.columnCount += 1
    } else {
      current = { startColumnKey: column.key, columnCount: 1 }
      spans.push(current)
    }
  }

  return spans
}

export function buildScheduleBoardColumns(
  view: ScheduleBoardView,
  audiences: ScheduleBoardAudience[],
  studyGroups: ScheduleBoardStudyGroup[],
  events: ScheduleBoardEvent[],
  unassignedItems: ScheduleBoardUnassignedItem[] = []
): ScheduleBoardColumn[] {
  if (view === 'audiences') {
    const availableGroups = new Map(studyGroups.map((group) => [group.id, { ...group, audienceIds: [...group.audienceIds] }]))
    for (const item of unassignedItems) {
      for (const group of item.studyGroups ?? []) {
        const existing = availableGroups.get(group.id)
        if (existing) {
          for (const audienceId of group.audienceIds) {
            if (!existing.audienceIds.includes(audienceId)) existing.audienceIds.push(audienceId)
          }
        } else {
          availableGroups.set(group.id, { ...group, audienceIds: [...group.audienceIds] })
        }
      }
    }
    const groupColumns = Array.from(availableGroups.values()).map((group) => ({
      key: `group:${group.id}`,
      name: group.name,
      subtitle: group.studentCount > 0 ? `${group.studentCount} студентов` : 'учебная группа',
      missing: false,
      audienceId: group.audienceIds[0] ?? null,
      audienceIds: group.audienceIds
    }))
    const representedAudienceIds = new Set(groupColumns.flatMap((column) => column.audienceIds))
    const fallbackColumns = audiences.filter((audience) => !representedAudienceIds.has(audience.id)).map((audience) => ({
      key: `audience:${audience.id}`,
      name: audience.name,
      subtitle: audience.studentCount > 0 ? `${audience.studentCount} студентов` : 'состав слушателей',
      missing: false,
      audienceId: audience.id,
      audienceIds: [audience.id]
    }))
    return [...groupColumns, ...fallbackColumns]
      .sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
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

    if (!event.teachers.length) continue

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

  if (view === 'teachers') {
    for (const item of unassignedItems) {
      item.teacherIds.forEach((teacherId, index) => {
        const key = `teacher:${teacherId}`
        if (columns.has(key)) return
        columns.set(key, {
          key,
          name: item.teacherNames[index] ?? `Преподаватель #${teacherId}`,
          subtitle: 'преподаватель',
          missing: false,
          teacherId
        })
      })
    }
  }

  return Array.from(columns.values()).sort((left, right) => {
    if (left.missing !== right.missing) return left.missing ? 1 : -1
    return left.name.localeCompare(right.name, 'ru', { numeric: true })
  })
}
