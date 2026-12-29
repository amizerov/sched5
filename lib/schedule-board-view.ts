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
  warning?: string
  isSubgroup?: boolean
  subgroupParentName?: string
  courseNo?: number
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
  const groups = event.studyGroups ?? []
  const representedAudienceIds = new Set(groups.flatMap((group) => group.audienceIds))
  return [
    ...groups.map(scheduleBoardStudyGroupKey),
    ...event.audiences.filter((audience) => !representedAudienceIds.has(audience.id))
      .map((audience) => `audience:${audience.id}`)
  ]
}

export function scheduleBoardStudyGroupKey(group: Pick<ScheduleBoardStudyGroup, 'id' | 'isLocal'>): string {
  return group.isLocal ? `local-group:${group.id}` : `group:${group.id}`
}

export function isScheduleBoardSubgroup(audience: ScheduleBoardAudience): boolean {
  return audience.audienceType === 'subgroup' || Boolean(audience.subgroupParentName)
}

function audienceColumnSubtitle(count: number, label: string, isSubgroup: boolean): string {
  const students = count > 0 ? `${count} студентов` : null
  if (isSubgroup) return students ? `Подгруппа · ${students}` : 'Подгруппа'
  return students ?? label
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
    if (view === 'audiences' && (column.isSubgroup || column.key.startsWith('audience:'))) {
      spans.push({ startColumnKey: column.key, columnCount: 1 })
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
    const availableGroups = new Map(studyGroups.map((group) => [
      scheduleBoardStudyGroupKey(group), { ...group, audienceIds: [...group.audienceIds] }
    ]))
    for (const item of unassignedItems) {
      for (const group of item.studyGroups ?? []) {
        const key = scheduleBoardStudyGroupKey(group)
        const existing = availableGroups.get(key)
        if (existing) {
          existing.courseNo ??= group.courseNo
          for (const audienceId of group.audienceIds) {
            if (!existing.audienceIds.includes(audienceId)) existing.audienceIds.push(audienceId)
          }
        } else {
          availableGroups.set(key, { ...group, audienceIds: [...group.audienceIds] })
        }
      }
    }
    const audiencesById = new Map(audiences.map((audience) => [audience.id, audience]))
    const groupColumns = Array.from(availableGroups.values()).map((group): ScheduleBoardColumn => {
      const localAudience = group.isLocal ? audiencesById.get(group.id) : undefined
      const isSubgroup = localAudience ? isScheduleBoardSubgroup(localAudience) : false
      return {
        key: scheduleBoardStudyGroupKey(group),
        name: group.name,
        subtitle: audienceColumnSubtitle(group.studentCount, 'учебная группа', isSubgroup),
        missing: false,
        isSubgroup,
        subgroupParentName: localAudience?.subgroupParentName,
        courseNo: group.courseNo ?? localAudience?.courseNo,
        audienceId: group.audienceIds[0] ?? null,
        audienceIds: group.audienceIds
      }
    })
    const representedAudienceIds = new Set(groupColumns.flatMap((column) => column.audienceIds))
    const fallbackColumns = audiences.filter((audience) => !representedAudienceIds.has(audience.id)).map((audience) => ({
      key: `audience:${audience.id}`,
      name: audience.name,
      subtitle: audienceColumnSubtitle(audience.studentCount, 'состав слушателей', isScheduleBoardSubgroup(audience)),
      missing: false,
      ...(audience.audienceType === 'stream' ? { warning: 'В потоке нет учебных групп' } : {}),
      isSubgroup: isScheduleBoardSubgroup(audience),
      subgroupParentName: audience.subgroupParentName,
      courseNo: audience.courseNo,
      audienceId: audience.id,
      audienceIds: [audience.id]
    }))
    return [...groupColumns, ...fallbackColumns]
      .sort((left, right) =>
        (left.courseNo ?? Number.MAX_SAFE_INTEGER) - (right.courseNo ?? Number.MAX_SAFE_INTEGER)
        || Number(Boolean(left.isSubgroup && !left.subgroupParentName)) - Number(Boolean(right.isSubgroup && !right.subgroupParentName))
        || (left.subgroupParentName ?? left.name).localeCompare(right.subgroupParentName ?? right.name, 'ru', { numeric: true })
        || Number(left.isSubgroup) - Number(right.isSubgroup)
        || left.name.localeCompare(right.name, 'ru', { numeric: true })
      )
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
