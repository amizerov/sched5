export const SCHEDULE_INTERCHANGE_FORMAT = 'ais-schedule-interchange' as const
export const SCHEDULE_INTERCHANGE_VERSION = 1 as const

export const SCHEDULE_INTERCHANGE_WARNING_CODES = [
  'SOURCE_AMBIGUITY',
  'SUBJECT_UNRESOLVED',
  'CLASS_TYPE_UNRESOLVED',
  'AUDIENCE_UNRESOLVED',
  'TEACHER_UNRESOLVED',
  'ROOM_UNRESOLVED',
  'RECURRENCE_UNRESOLVED',
  'MULTIPLE_MATCHES',
  'UNSUPPORTED_SOURCE_FRAGMENT'
] as const

export type ScheduleInterchangeWarningCode = typeof SCHEDULE_INTERCHANGE_WARNING_CODES[number]
export type ScheduleInterchangeDay = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN'
export type ScheduleInterchangeSemester = 'autumn' | 'spring' | 'other'
export type ScheduleInterchangeEducationLevel =
  | 'bachelor'
  | 'specialist'
  | 'master'
  | 'postgraduate'
  | 'secondary_professional'
  | 'unknown'
export type ScheduleInterchangeEducationForm = 'full_time' | 'part_time' | 'extramural' | 'unknown'
export type ScheduleInterchangeAudienceKind = 'study_group' | 'stream' | 'subgroup' | 'individual' | 'unknown'
export type ScheduleInterchangeClassTypeCode =
  | 'lecture'
  | 'seminar'
  | 'laboratory'
  | 'practicum'
  | 'assessment'
  | 'exam'
  | 'physical_education'
  | 'other'

export type ScheduleInterchangeExtensionBag = Record<string, unknown>
export type ScheduleInterchangeAttributeValue = string | number | boolean | null

export type ScheduleInterchangeNamedIdentity = {
  externalId: string | null
  name: string
}

export type ScheduleInterchangeSource = {
  type: string
  name: string
  documentId: string
  generatedAt: string | null
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeCalendar = {
  startDate: string
  endDate: string
  weekCount: number | null
}

export type ScheduleInterchangeContext = {
  academicYear: string
  semester: ScheduleInterchangeSemester
  faculty: ScheduleInterchangeNamedIdentity
  educationLevel: ScheduleInterchangeEducationLevel | null
  educationForm: ScheduleInterchangeEducationForm | null
  course: number | null
  timezone: string
  calendar?: ScheduleInterchangeCalendar | null
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeAudience = ScheduleInterchangeNamedIdentity & {
  key: string
  kind: ScheduleInterchangeAudienceKind
  attributes?: Record<string, ScheduleInterchangeAttributeValue>
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeTeacher = ScheduleInterchangeNamedIdentity & {
  key: string
  position: string | null
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeRoom = ScheduleInterchangeNamedIdentity & {
  key: string
  building: string | null
  capacity?: number | null
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeResources = {
  audiences: ScheduleInterchangeAudience[]
  teachers: ScheduleInterchangeTeacher[]
  rooms: ScheduleInterchangeRoom[]
}

export type ScheduleInterchangeSubject = ScheduleInterchangeNamedIdentity

export type ScheduleInterchangeClassType = ScheduleInterchangeNamedIdentity & {
  code: ScheduleInterchangeClassTypeCode | null
}

export type ScheduleInterchangeTermWeeksRecurrence = {
  kind: 'term_weeks'
  startWeek: number
  endWeek: number | null
  intervalWeeks: number
  excludedWeeks: number[]
}

export type ScheduleInterchangeExplicitDatesRecurrence = {
  kind: 'explicit_dates'
  dates: string[]
}

export type ScheduleInterchangeRecurrence =
  | ScheduleInterchangeTermWeeksRecurrence
  | ScheduleInterchangeExplicitDatesRecurrence

export type ScheduleInterchangeSourceFragment = {
  locator: string
  rawText: string
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeWarning = {
  code: ScheduleInterchangeWarningCode
  message: string
  locator?: string | null
  resourceKey?: string | null
}

export type ScheduleInterchangePlacement = {
  key: string
  day: ScheduleInterchangeDay
  startTime: string
  endTime: string
  academicHours: number
  roomKey: string | null
  recurrence: ScheduleInterchangeRecurrence
  sourcePair?: string | null
  comment?: string | null
  source?: ScheduleInterchangeSourceFragment | null
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeActivity = {
  key: string
  subject: ScheduleInterchangeSubject
  classType: ScheduleInterchangeClassType | null
  audienceKeys: string[]
  teacherKeys: string[]
  placements: ScheduleInterchangePlacement[]
  source: ScheduleInterchangeSourceFragment
  notes: string[]
  warnings: ScheduleInterchangeWarning[]
  extensions?: ScheduleInterchangeExtensionBag
}

export type ScheduleInterchangeDocumentV1 = {
  format: typeof SCHEDULE_INTERCHANGE_FORMAT
  version: typeof SCHEDULE_INTERCHANGE_VERSION
  source: ScheduleInterchangeSource
  context: ScheduleInterchangeContext
  resources: ScheduleInterchangeResources
  activities: ScheduleInterchangeActivity[]
  warnings: ScheduleInterchangeWarning[]
  extensions?: ScheduleInterchangeExtensionBag
}

export const SCHEDULE_INTERCHANGE_SEMANTIC_CODES = [
  'INVALID_FORMAT',
  'UNSUPPORTED_VERSION',
  'EMPTY_VALUE',
  'DUPLICATE_KEY',
  'UNKNOWN_REFERENCE',
  'INVALID_TIME_RANGE',
  'INVALID_ACADEMIC_HOURS',
  'INVALID_RECURRENCE',
  'DUPLICATE_PLACEMENT'
] as const

export type ScheduleInterchangeSemanticCode = typeof SCHEDULE_INTERCHANGE_SEMANTIC_CODES[number]

export type ScheduleInterchangeSemanticIssue = {
  code: ScheduleInterchangeSemanticCode
  path: string
  message: string
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_PATTERN = /^(\d{2}):(\d{2})$/

function isValidDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function timeToMinutes(value: string): number | null {
  const match = TIME_PATTERN.exec(value)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return hours * 60 + minutes
}

function hasText(value: string): boolean {
  return value.trim().length > 0
}

function addDuplicateKeyIssues<T extends { key: string }>(
  values: T[],
  path: string,
  issues: ScheduleInterchangeSemanticIssue[]
): void {
  const seen = new Set<string>()
  values.forEach((value, index) => {
    const itemPath = `${path}[${index}].key`
    if (!hasText(value.key)) {
      issues.push({ code: 'EMPTY_VALUE', path: itemPath, message: 'Ключ не может быть пустым.' })
    } else if (seen.has(value.key)) {
      issues.push({ code: 'DUPLICATE_KEY', path: itemPath, message: `Ключ ${value.key} повторяется.` })
    }
    seen.add(value.key)
  })
}

function validateRecurrence(
  recurrence: ScheduleInterchangeRecurrence,
  path: string,
  issues: ScheduleInterchangeSemanticIssue[]
): void {
  if (recurrence.kind === 'explicit_dates') {
    if (!recurrence.dates.length) {
      issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.dates`, message: 'Нужна хотя бы одна дата.' })
      return
    }
    const seen = new Set<string>()
    recurrence.dates.forEach((date, index) => {
      if (!isValidDate(date)) {
        issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.dates[${index}]`, message: `Некорректная дата ${date}.` })
      } else if (seen.has(date)) {
        issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.dates[${index}]`, message: `Дата ${date} повторяется.` })
      }
      seen.add(date)
    })
    return
  }

  if (!Number.isInteger(recurrence.startWeek) || recurrence.startWeek < 1) {
    issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.startWeek`, message: 'Начальная неделя должна быть положительным целым числом.' })
  }
  if (recurrence.endWeek != null && (!Number.isInteger(recurrence.endWeek) || recurrence.endWeek < recurrence.startWeek)) {
    issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.endWeek`, message: 'Конечная неделя не может быть раньше начальной.' })
  }
  if (!Number.isInteger(recurrence.intervalWeeks) || recurrence.intervalWeeks < 1) {
    issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.intervalWeeks`, message: 'Интервал должен быть положительным целым числом.' })
  }
  const excluded = new Set<number>()
  recurrence.excludedWeeks.forEach((week, index) => {
    if (
      !Number.isInteger(week)
      || week < recurrence.startWeek
      || (recurrence.endWeek != null && week > recurrence.endWeek)
      || excluded.has(week)
    ) {
      issues.push({ code: 'INVALID_RECURRENCE', path: `${path}.excludedWeeks[${index}]`, message: `Неделя ${week} не входит в уникальный допустимый диапазон.` })
    }
    excluded.add(week)
  })
}

/**
 * Checks cross-references and business invariants after JSON Schema validation.
 * It does not resolve source names to database identifiers and never writes data.
 */
export function validateScheduleInterchangeSemantics(
  document: ScheduleInterchangeDocumentV1
): ScheduleInterchangeSemanticIssue[] {
  const issues: ScheduleInterchangeSemanticIssue[] = []
  if (document.format !== SCHEDULE_INTERCHANGE_FORMAT) {
    issues.push({ code: 'INVALID_FORMAT', path: 'format', message: `Ожидается формат ${SCHEDULE_INTERCHANGE_FORMAT}.` })
  }
  if (document.version !== SCHEDULE_INTERCHANGE_VERSION) {
    issues.push({ code: 'UNSUPPORTED_VERSION', path: 'version', message: `Версия ${document.version} не поддерживается.` })
  }

  if (!hasText(document.source.name)) {
    issues.push({ code: 'EMPTY_VALUE', path: 'source.name', message: 'Название источника не может быть пустым.' })
  }
  if (!hasText(document.context.academicYear)) {
    issues.push({ code: 'EMPTY_VALUE', path: 'context.academicYear', message: 'Учебный год обязателен.' })
  }
  if (!hasText(document.context.faculty.name)) {
    issues.push({ code: 'EMPTY_VALUE', path: 'context.faculty.name', message: 'Факультет обязателен.' })
  }
  const calendar = document.context.calendar
  if (calendar) {
    if (!isValidDate(calendar.startDate) || !isValidDate(calendar.endDate) || calendar.startDate > calendar.endDate) {
      issues.push({ code: 'INVALID_RECURRENCE', path: 'context.calendar', message: 'Календарь должен содержать корректный возрастающий диапазон дат.' })
    }
    if (calendar.weekCount != null && (!Number.isInteger(calendar.weekCount) || calendar.weekCount < 1)) {
      issues.push({ code: 'INVALID_RECURRENCE', path: 'context.calendar.weekCount', message: 'Количество недель должно быть положительным целым числом.' })
    }
  }

  addDuplicateKeyIssues(document.resources.audiences, 'resources.audiences', issues)
  addDuplicateKeyIssues(document.resources.teachers, 'resources.teachers', issues)
  addDuplicateKeyIssues(document.resources.rooms, 'resources.rooms', issues)
  addDuplicateKeyIssues(document.activities, 'activities', issues)

  const audienceKeys = new Set(document.resources.audiences.map((item) => item.key))
  const teacherKeys = new Set(document.resources.teachers.map((item) => item.key))
  const roomKeys = new Set(document.resources.rooms.map((item) => item.key))

  document.activities.forEach((activity, activityIndex) => {
    const path = `activities[${activityIndex}]`
    if (!hasText(activity.subject.name)) {
      issues.push({ code: 'EMPTY_VALUE', path: `${path}.subject.name`, message: 'Название дисциплины обязательно.' })
    }
    if (!activity.audienceKeys.length) {
      issues.push({ code: 'EMPTY_VALUE', path: `${path}.audienceKeys`, message: 'Занятию нужен хотя бы один состав слушателей.' })
    }
    activity.audienceKeys.forEach((key, index) => {
      if (!audienceKeys.has(key)) {
        issues.push({ code: 'UNKNOWN_REFERENCE', path: `${path}.audienceKeys[${index}]`, message: `Состав ${key} отсутствует в resources.audiences.` })
      }
    })
    activity.teacherKeys.forEach((key, index) => {
      if (!teacherKeys.has(key)) {
        issues.push({ code: 'UNKNOWN_REFERENCE', path: `${path}.teacherKeys[${index}]`, message: `Преподаватель ${key} отсутствует в resources.teachers.` })
      }
    })
    if (!activity.placements.length) {
      issues.push({ code: 'EMPTY_VALUE', path: `${path}.placements`, message: 'Занятию нужно хотя бы одно положение.' })
    }
    addDuplicateKeyIssues(activity.placements, `${path}.placements`, issues)

    const placementSignatures = new Set<string>()
    activity.placements.forEach((placement, placementIndex) => {
      const placementPath = `${path}.placements[${placementIndex}]`
      const start = timeToMinutes(placement.startTime)
      const end = timeToMinutes(placement.endTime)
      if (start == null || end == null || end <= start) {
        issues.push({ code: 'INVALID_TIME_RANGE', path: placementPath, message: `Интервал ${placement.startTime}–${placement.endTime} некорректен.` })
      }
      if (!Number.isFinite(placement.academicHours) || placement.academicHours <= 0) {
        issues.push({ code: 'INVALID_ACADEMIC_HOURS', path: `${placementPath}.academicHours`, message: 'Учебные часы должны быть положительным числом.' })
      }
      if (placement.roomKey != null && !roomKeys.has(placement.roomKey)) {
        issues.push({ code: 'UNKNOWN_REFERENCE', path: `${placementPath}.roomKey`, message: `Аудитория ${placement.roomKey} отсутствует в resources.rooms.` })
      }
      validateRecurrence(placement.recurrence, `${placementPath}.recurrence`, issues)

      const signature = `${placement.day}|${placement.startTime}|${placement.endTime}|${placement.roomKey ?? ''}|${JSON.stringify(placement.recurrence)}`
      if (placementSignatures.has(signature)) {
        issues.push({ code: 'DUPLICATE_PLACEMENT', path: placementPath, message: 'Одинаковое положение повторяется внутри одного занятия.' })
      }
      placementSignatures.add(signature)
    })
  })

  return issues
}
