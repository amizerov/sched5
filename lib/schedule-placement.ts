export type PlacementSeverity = 'hard' | 'soft' | 'info'

export type PlacementRuleCode =
  | 'INVALID_INTERVAL'
  | 'ROOM_OVERLAP'
  | 'TEACHER_OVERLAP'
  | 'STUDENT_OVERLAP'
  | 'AUDIENCE_OVERLAP'
  | 'ROOM_CAPACITY'
  | 'LISTENER_COUNT_UNKNOWN'

export interface PlacementViolation {
  ruleCode: PlacementRuleCode
  severity: PlacementSeverity
  message: string
  resourceType?: 'student' | 'audience' | 'teacher' | 'room' | 'building'
  resourceIds: number[]
  conflictingScheduleIds: number[]
  penalty: number
}

export interface PlacementCheck {
  allowed: boolean
  violations: PlacementViolation[]
  listenerCount?: number | null
  roomCapacity?: number | null
}

export function collectRoomCapacityWarnings(warnings: Set<string>, check: PlacementCheck): void {
  for (const violation of check.violations) {
    if (violation.ruleCode === 'ROOM_CAPACITY') warnings.add(violation.message)
  }
}

export interface PlacementConflictRow {
  scheduleId: number
  seriesName: string
  startDt: Date | string
  endDt: Date | string
  roomConflict: boolean
  teacherOverlapCount: number
  studentOverlapCount: number
  audienceOverlapCount: number
}

export interface PlacementCheckFacts {
  startDt: Date | string
  endDt: Date | string
  roomId?: number | null
  roomName?: string | null
  teacherIds: number[]
  audienceIds: number[]
  listenerCount: number | null
  roomCapacity: number | null
  conflicts: PlacementConflictRow[]
}

export function positivePlacementCount(value: unknown): number | null {
  const count = Number(value)
  return Number.isFinite(count) && count > 0 ? Math.trunc(count) : null
}

export function parseRoomCapacity(roomName?: string | null): number | null {
  const match = String(roomName ?? '').match(/\((\d+)\s+мест/i)
  return match ? positivePlacementCount(match[1]) : null
}

export function resolveListenerCount(
  actualCount: unknown,
  expectedCount: unknown,
  fallbackCount: unknown
): number | null {
  return positivePlacementCount(actualCount)
    ?? positivePlacementCount(expectedCount)
    ?? positivePlacementCount(fallbackCount)
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

function formatDate(value: Date | string): string {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return 'неизвестная дата'
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(date)
}

function formatTime(value: Date | string): string {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return '--:--'
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function conflictLabel(conflict: PlacementConflictRow): string {
  const seriesName = conflict.seriesName.trim() || `занятие №${conflict.scheduleId}`
  return `«${seriesName}», ${formatDate(conflict.startDt)} ${formatTime(conflict.startDt)}–${formatTime(conflict.endDt)} (занятие №${conflict.scheduleId})`
}

export function buildPlacementCheck(facts: PlacementCheckFacts): PlacementCheck {
  const violations: PlacementViolation[] = []
  const start = toDate(facts.startDt)
  const end = toDate(facts.endDt)

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    violations.push({
      ruleCode: 'INVALID_INTERVAL',
      severity: 'hard',
      message: 'Время окончания занятия должно быть позже времени начала.',
      resourceIds: [],
      conflictingScheduleIds: [],
      penalty: 0
    })
  }

  for (const conflict of facts.conflicts) {
    const conflictingScheduleIds = [conflict.scheduleId]
    const label = conflictLabel(conflict)

    if (conflict.roomConflict && facts.roomId != null) {
      violations.push({
        ruleCode: 'ROOM_OVERLAP',
        severity: 'hard',
        message: `${facts.roomName?.trim() || `Аудитория #${facts.roomId}`} уже занята: ${label}.`,
        resourceType: 'room',
        resourceIds: [facts.roomId],
        conflictingScheduleIds,
        penalty: 0
      })
    }

    if (conflict.teacherOverlapCount > 0) {
      violations.push({
        ruleCode: 'TEACHER_OVERLAP',
        severity: 'hard',
        message: `${conflict.teacherOverlapCount > 1 ? 'Преподаватели заняты' : 'Преподаватель занят'}: ${label}.`,
        resourceType: 'teacher',
        resourceIds: facts.teacherIds,
        conflictingScheduleIds,
        penalty: 0
      })
    }

    if (conflict.studentOverlapCount > 0) {
      violations.push({
        ruleCode: 'STUDENT_OVERLAP',
        severity: 'hard',
        message: `Пересекается состав слушателей: ${conflict.studentOverlapCount} студ. уже участвуют в ${label}.`,
        resourceType: 'student',
        resourceIds: [],
        conflictingScheduleIds,
        penalty: 0
      })
    } else if (conflict.audienceOverlapCount > 0) {
      violations.push({
        ruleCode: 'AUDIENCE_OVERLAP',
        severity: 'hard',
        message: `Состав слушателей уже занят: ${label}.`,
        resourceType: 'audience',
        resourceIds: facts.audienceIds,
        conflictingScheduleIds,
        penalty: 0
      })
    }
  }

  if (
    facts.roomId != null
    && facts.listenerCount != null
    && facts.listenerCount > 0
    && facts.roomCapacity != null
    && facts.roomCapacity > 0
    && facts.listenerCount > facts.roomCapacity
  ) {
    const roomLabel = String(facts.roomName ?? '').trim().replace(/\s*\(\d+\s+мест[^)]*\)$/i, '')
    violations.push({
      ruleCode: 'ROOM_CAPACITY',
      severity: 'soft',
      message: `${roomLabel || `Аудитория #${facts.roomId}`}: мест — ${facts.roomCapacity}, слушателей — ${facts.listenerCount}.`,
      resourceType: 'room',
      resourceIds: [facts.roomId],
      conflictingScheduleIds: [],
      penalty: 0
    })
  }

  if (facts.roomId != null && facts.audienceIds.length > 0 && facts.listenerCount == null) {
    violations.push({
      ruleCode: 'LISTENER_COUNT_UNKNOWN',
      severity: 'soft',
      message: 'Не задана численность группы; вместимость аудитории не проверена.',
      resourceType: 'audience',
      resourceIds: facts.audienceIds,
      conflictingScheduleIds: [],
      penalty: 0
    })
  }

  return {
    allowed: !violations.some((violation) => violation.severity === 'hard'),
    violations
  }
}
