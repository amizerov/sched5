import type {
  ScheduleAuditEvent,
  ScheduleAuditOperation
} from './schedule-audit'
import { comparableSeriesSlotSnapshots } from './series-audit-time-override'

export type FieldChange = {
  key: string
  label: string
  before: string
  after: string
}

export type RelationChange = {
  id: string
  kind: 'added' | 'removed' | 'changed'
  text: string
}

export type SlotChange = {
  id: string
  kind: 'added' | 'removed' | 'changed'
  text: string
}

export type LessonChangeKind =
  | 'added'
  | 'removed'
  | 'cancelled'
  | 'restored'
  | 'moved'
  | 'room'
  | 'teacher'
  | 'time'
  | 'comment'
  | 'changed'

export type LessonChange = {
  id: string
  lessonId: number | null
  kind: LessonChangeKind
  date: string
  time: string
  change: string
  before: string
  after: string
}

export type AuditSummary = {
  addedLessons: number
  removedLessons: number
  changedLessons: number
  text: string
}

export type ObjectCardField = {
  key: string
  label: string
  value: string
}

export type AuditPresentation = {
  title: string
  subtitle: string
  reason: string
  operation: ScheduleAuditOperation
  summary: AuditSummary
  mainFields: FieldChange[]
  teachers: RelationChange[]
  audiences: RelationChange[]
  templateSlots: SlotChange[]
  lessons: LessonChange[]
  objectCard: ObjectCardField[]
}

const TECHNICAL_KEYS = new Set([
  'row_version',
  'updated_at',
  'created_at',
  'manual_override_mask',
  'manual_override_at',
  'lock_mask',
  'is_manual_override',
  'series_slot_id',
  'occurrence_no'
])

const STRUCTURAL_KEYS = new Set([
  'lessons',
  'teachers',
  'audiences',
  'template_slots'
])

const NAME_COMPANION_KEYS = new Set([
  'subject_name',
  'class_type_name',
  'prepod_name',
  'audience_name'
])

const INTERNAL_ID_KEYS = new Set([
  'id',
  'timetable_id',
  'educplan_id',
  'subplan_id',
  'subject_id',
  'prepod_id',
  'classType_id',
  'room_id',
  'bellSchema_id',
  'type_business_id',
  'facultet_id'
])

const FIELD_LABELS: Record<string, string> = {
  name: 'Название',
  description: 'Описание',
  academic_year: 'Учебный год',
  period_type: 'Тип периода',
  period_name: 'Семестр',
  start_date: 'Дата начала',
  end_date: 'Дата окончания',
  status: 'Статус',
  is_working: 'Рабочее расписание',
  working_selected_at: 'Назначено рабочим',
  subject_id: 'Дисциплина',
  prepod_id: 'Основной преподаватель',
  classType_id: 'Тип занятия',
  hoursLoad: 'Нагрузка',
  weeks_count: 'Количество недель',
  bellSchema_id: 'Схема звонков',
  kurs: 'Курс',
  type_business_id: 'Вид нагрузки',
  educ_year_start: 'Год начала обучения'
}

const ROLE_LABELS: Record<string, string> = {
  participant: 'участник',
  observer: 'наблюдатель',
  primary: 'основной'
}

type Snapshot = Record<string, unknown>

function isRecord(value: unknown): value is Snapshot {
  return value != null && typeof value === 'object' && !Array.isArray(value)
}

function parseSnapshot(value: string | null): Snapshot {
  if (!value) return {}
  try {
    const parsed = JSON.parse(value)
    return isRecord(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function asArray(value: unknown): Snapshot[] {
  return Array.isArray(value) ? value.filter(isRecord) : []
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize)
  if (!isRecord(value)) return value ?? null
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !TECHNICAL_KEYS.has(key))
      .map(([key, nested]) => [key, normalize(nested)])
  )
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}

function nonEmpty(value: unknown): string | null {
  if (value == null) return null
  const text = String(value).trim()
  return text ? text : null
}

function displayDate(value: unknown): string {
  const text = nonEmpty(value)
  if (!text) return '—'
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : text
}

function displayTime(value: unknown): string {
  const text = nonEmpty(value)
  if (!text) return '—'
  const match = text.match(/T(\d{2}):(\d{2})/)
    ?? text.match(/^(\d{2}):(\d{2})/)
  return match ? `${match[1]}:${match[2]}` : text
}

function displayValue(value: unknown): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  if (typeof value === 'number') return String(value)
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
      const date = displayDate(value)
      const time = displayTime(value)
      return time === '—' ? date : `${date}, ${time}`
    }
    return value
  }
  return 'Изменено'
}

function entityName(event: ScheduleAuditEvent): string {
  return event.entityType === 'Timetable' ? 'расписания' : 'занятия'
}

function entityTitle(event: ScheduleAuditEvent): string {
  const operation = event.operation === 'CREATE'
    ? 'Создание'
    : event.operation === 'DELETE'
      ? 'Удаление'
      : event.operation === 'ARCHIVE'
        ? 'Архивирование'
        : event.operation === 'SET_WORKING'
          ? 'Назначение рабочего'
          : 'Изменение'
  const entity = event.entityType === 'Timetable' ? 'расписания' : 'занятия'
  return `${operation} ${entity}${event.entityId == null ? '' : ` №${event.entityId}`}`
}

function formatEventDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

function roleLabel(value: string | null): string {
  const labels: Record<string, string> = {
    system_admin: 'Системный администратор',
    faculty_dispatcher: 'Диспетчер факультета',
    schedule_editor: 'Редактор расписания',
    viewer: 'Наблюдатель'
  }
  return value ? labels[value] ?? value : 'роль не указана'
}

function scalarDisplay(snapshot: Snapshot, key: string): string {
  if (key === 'subject_id') {
    return nonEmpty(snapshot.subject_name) ?? `Дисциплина №${displayValue(snapshot[key])}`
  }
  if (key === 'classType_id') {
    return nonEmpty(snapshot.class_type_name) ?? `Тип занятия №${displayValue(snapshot[key])}`
  }
  if (key === 'prepod_id') {
    return nonEmpty(snapshot.prepod_name) ?? `Преподаватель №${displayValue(snapshot[key])}`
  }
  if (key === 'room_id') {
    return nonEmpty(snapshot.room_name) ?? `Аудитория №${displayValue(snapshot[key])}`
  }
  return displayValue(snapshot[key])
}

function buildMainFields(before: Snapshot, after: Snapshot): FieldChange[] {
  const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
  return keys
    .filter((key) => !TECHNICAL_KEYS.has(key))
    .filter((key) => !STRUCTURAL_KEYS.has(key))
    .filter((key) => !NAME_COMPANION_KEYS.has(key))
    .filter((key) => !INTERNAL_ID_KEYS.has(key) || ['subject_id', 'prepod_id', 'classType_id'].includes(key))
    .filter((key) => !sameValue(before[key], after[key]))
    .map((key) => ({
      key,
      label: FIELD_LABELS[key] ?? key,
      before: scalarDisplay(before, key),
      after: scalarDisplay(after, key)
    }))
}

function relationIdentity(item: Snapshot, key: 'prepod_id' | 'audience_id'): string | null {
  const value = item[key]
  return value == null ? null : String(value)
}

function teacherName(item: Snapshot): string {
  return nonEmpty(item.prepod_name)
    ?? nonEmpty(item.name)
    ?? `Преподаватель №${displayValue(item.prepod_id)}`
}

function audienceName(item: Snapshot): string {
  return nonEmpty(item.audience_name)
    ?? nonEmpty(item.name)
    ?? `Состав №${displayValue(item.audience_id)}`
}

function relationMap(items: Snapshot[], key: 'prepod_id' | 'audience_id'): Map<string, Snapshot> {
  const result = new Map<string, Snapshot>()
  for (const item of items) {
    const id = relationIdentity(item, key)
    if (id) result.set(id, item)
  }
  return result
}

function buildTeacherChanges(before: Snapshot[], after: Snapshot[]): RelationChange[] {
  const left = relationMap(before, 'prepod_id')
  const right = relationMap(after, 'prepod_id')
  const ids = Array.from(new Set([...left.keys(), ...right.keys()]))
  return ids.flatMap((id): RelationChange[] => {
    const previous = left.get(id)
    const next = right.get(id)
    if (!previous && next) {
      return [{ id, kind: 'added' as const, text: `Добавлен преподаватель ${teacherName(next)}` }]
    }
    if (previous && !next) {
      return [{ id, kind: 'removed' as const, text: `Удалён преподаватель ${teacherName(previous)}` }]
    }
    return []
  })
}

function buildAudienceChanges(before: Snapshot[], after: Snapshot[]): RelationChange[] {
  const left = relationMap(before, 'audience_id')
  const right = relationMap(after, 'audience_id')
  const ids = Array.from(new Set([...left.keys(), ...right.keys()]))
  return ids.flatMap((id): RelationChange[] => {
    const previous = left.get(id)
    const next = right.get(id)
    if (!previous && next) {
      return [{ id, kind: 'added' as const, text: `Добавлен состав ${audienceName(next)}` }]
    }
    if (previous && !next) {
      return [{ id, kind: 'removed' as const, text: `Удалён состав ${audienceName(previous)}` }]
    }
    if (previous && next && previous.role_type !== next.role_type) {
      const beforeRole = ROLE_LABELS[String(previous.role_type ?? '')] ?? displayValue(previous.role_type)
      const afterRole = ROLE_LABELS[String(next.role_type ?? '')] ?? displayValue(next.role_type)
      return [{
        id,
        kind: 'changed' as const,
        text: `Изменена роль состава ${audienceName(next)}: ${beforeRole} → ${afterRole}`
      }]
    }
    return []
  })
}

function slotIdentity(item: Snapshot): string {
  return String(item.id ?? `${item.day_of_week ?? '?'}:${item.slot_index ?? item.paraNum_id ?? '?'}`)
}

function slotLabel(item: Snapshot): string {
  const day = displayValue(item.day_of_week)
  if (item.placement_mode === 'free') {
    const room = nonEmpty(item.room_name) ?? (item.room_id == null ? '' : `, аудитория №${item.room_id}`)
    return `день ${day}, свободное время ${displayTime(item.start_time)}–${displayTime(item.end_time)}${room ? `, ${room}` : ''}`
  }
  const pair = displayValue(item.para_num ?? item.paraNum_id ?? item.slot_index)
  const room = nonEmpty(item.room_name) ?? (item.room_id == null ? '' : `, аудитория №${item.room_id}`)
  return `день ${day}, пара ${pair}${room ? `, ${room}` : ''}`
}

function buildSlotChanges(before: Snapshot[], after: Snapshot[]): SlotChange[] {
  const left = new Map(before.map((item) => [slotIdentity(item), item]))
  const right = new Map(after.map((item) => [slotIdentity(item), item]))
  return Array.from(new Set([...left.keys(), ...right.keys()])).flatMap((id): SlotChange[] => {
    const previous = left.get(id)
    const next = right.get(id)
    if (!previous && next) return [{ id, kind: 'added' as const, text: `Добавлен слот: ${slotLabel(next)}` }]
    if (previous && !next) return [{ id, kind: 'removed' as const, text: `Удалён слот: ${slotLabel(previous)}` }]
    const comparable = previous && next ? comparableSeriesSlotSnapshots(previous, next) : null
    if (previous && next && comparable && !sameValue(comparable[0], comparable[1])) {
      return [{ id, kind: 'changed' as const, text: `Изменён слот: ${slotLabel(previous)} → ${slotLabel(next)}` }]
    }
    return []
  })
}

function lessonIdentity(item: Snapshot): string | null {
  const value = item.id ?? item.schedule_id
  return value == null ? null : String(value)
}

function lessonMap(items: Snapshot[]): Map<string, Snapshot> {
  const result = new Map<string, Snapshot>()
  for (const item of items) {
    const id = lessonIdentity(item)
    if (id) result.set(id, item)
  }
  return result
}

function lessonDate(item: Snapshot): string {
  return displayDate(item.startDt)
}

function lessonTime(item: Snapshot): string {
  const start = displayTime(item.startDt)
  const end = displayTime(item.endDt)
  return start === '—' && end === '—' ? '—' : `${start}–${end}`
}

function lessonPair(item: Snapshot): string {
  const pair = nonEmpty(item.paraNum)
  return pair ? `${pair} пара, ${lessonTime(item)}` : lessonTime(item)
}

function lessonRoom(item: Snapshot): string {
  return nonEmpty(item.room_name)
    ?? (item.room_id == null ? 'не указана' : `Аудитория №${item.room_id}`)
}

function lessonTeachers(item: Snapshot): string {
  const teachers = asArray(item.teachers)
  if (teachers.length) return teachers.map(teacherName).join(', ')
  return nonEmpty(item.prepod_name)
    ?? (item.prepod_id == null ? 'не указаны' : `Преподаватель №${item.prepod_id}`)
}

function createLessonChange(
  lesson: Snapshot,
  id: string,
  kind: LessonChangeKind,
  change: string,
  before = '—',
  after = '—'
): LessonChange {
  return {
    id: `${id}:${kind}:${change}`,
    lessonId: Number.isFinite(Number(id)) ? Number(id) : null,
    kind,
    date: lessonDate(lesson),
    time: lessonPair(lesson),
    change,
    before,
    after
  }
}

function meaningfulLessonChanged(before: Snapshot, after: Snapshot): boolean {
  const meaningful = (item: Snapshot) => Object.fromEntries(
    Object.entries(item)
      .filter(([key]) => !TECHNICAL_KEYS.has(key))
      .filter(([key]) => key !== 'id' && key !== 'schedule_id')
  )
  return !sameValue(meaningful(before), meaningful(after))
}

function snapshotFlag(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function buildLessonChanges(before: Snapshot[], after: Snapshot[]): LessonChange[] {
  const left = lessonMap(before)
  const right = lessonMap(after)
  const result: LessonChange[] = []

  for (const id of Array.from(new Set([...left.keys(), ...right.keys()]))) {
    const previous = left.get(id)
    const next = right.get(id)
    if (!previous && next) {
      result.push(createLessonChange(next, id, 'added', 'Добавлено', '—', `${lessonRoom(next)} · ${lessonTeachers(next)}`))
      continue
    }
    if (previous && !next) {
      result.push(createLessonChange(previous, id, 'removed', 'Удалено', `${lessonRoom(previous)} · ${lessonTeachers(previous)}`, '—'))
      continue
    }
    if (!previous || !next || !meaningfulLessonChanged(previous, next)) continue

    const wasCancelled = snapshotFlag(previous.is_cancelled)
    const isCancelled = snapshotFlag(next.is_cancelled)
    if (!wasCancelled && isCancelled) {
      result.push(createLessonChange(
        next,
        id,
        'cancelled',
        'Отменено',
        `${lessonDate(previous)} · ${lessonPair(previous)}`,
        'Плановое занятие оставлено пустым'
      ))
    } else if (wasCancelled && !isCancelled) {
      result.push(createLessonChange(
        next,
        id,
        'restored',
        'Восстановлено',
        'Плановое занятие было отменено',
        `${lessonDate(next)} · ${lessonPair(next)}`
      ))
    }

    const dateOrPairChanged = displayDate(previous.startDt) !== displayDate(next.startDt)
      || String(previous.paraNum ?? '') !== String(next.paraNum ?? '')
    if (dateOrPairChanged) {
      result.push(createLessonChange(next, id, 'moved', 'Перенесено', `${lessonDate(previous)} · ${lessonPair(previous)}`, `${lessonDate(next)} · ${lessonPair(next)}`))
    } else if (lessonTime(previous) !== lessonTime(next)) {
      result.push(createLessonChange(next, id, 'time', 'Изменено время', lessonTime(previous), lessonTime(next)))
    }

    if (previous.room_id !== next.room_id || nonEmpty(previous.room_name) !== nonEmpty(next.room_name)) {
      result.push(createLessonChange(next, id, 'room', 'Изменена аудитория', lessonRoom(previous), lessonRoom(next)))
    }
    if (lessonTeachers(previous) !== lessonTeachers(next)) {
      result.push(createLessonChange(next, id, 'teacher', 'Изменён преподаватель', lessonTeachers(previous), lessonTeachers(next)))
    }
    if (nonEmpty(previous.comment) !== nonEmpty(next.comment)) {
      result.push(createLessonChange(next, id, 'comment', 'Изменён комментарий', displayValue(previous.comment), displayValue(next.comment)))
    }

    const representedKeys = new Set([
      'id', 'schedule_id', 'startDt', 'endDt', 'paraNum', 'room_id', 'room_name',
      'prepod_id', 'prepod_name', 'teachers', 'comment', 'audiences', 'classType_id',
      'is_cancelled',
      ...TECHNICAL_KEYS
    ])
    const otherChanged = Array.from(new Set([...Object.keys(previous), ...Object.keys(next)]))
      .some((key) => !representedKeys.has(key) && !sameValue(previous[key], next[key]))
    if (otherChanged && !result.some((change) => change.id.startsWith(`${id}:`))) {
      result.push(createLessonChange(next, id, 'changed', 'Изменены параметры'))
    }
  }

  return result.sort((leftItem, rightItem) => (
    `${leftItem.date}|${leftItem.time}|${leftItem.id}`.localeCompare(
      `${rightItem.date}|${rightItem.time}|${rightItem.id}`,
      'ru',
      { numeric: true }
    )
  ))
}

function buildObjectCard(snapshot: Snapshot, event: ScheduleAuditEvent): ObjectCardField[] {
  const lessons = asArray(snapshot.lessons)
  const teachers = asArray(snapshot.teachers)
  const audiences = asArray(snapshot.audiences)
  const planLoadCount = Number(snapshot.plan_load_count ?? 0)
  const period = [displayDate(snapshot.start_date), displayDate(snapshot.end_date)]
    .filter((value) => value !== '—')
    .join(' — ')

  const fields: ObjectCardField[] = [
    { key: 'name', label: 'Название', value: nonEmpty(snapshot.name) ?? entityTitle(event) },
    { key: 'subject', label: 'Дисциплина', value: nonEmpty(snapshot.subject_name) ?? (snapshot.subject_id == null ? '—' : `Дисциплина №${snapshot.subject_id}`) },
    { key: 'classType', label: 'Тип занятия', value: nonEmpty(snapshot.class_type_name) ?? (snapshot.classType_id == null ? '—' : `Тип занятия №${snapshot.classType_id}`) },
    { key: 'teachers', label: 'Преподаватели', value: teachers.length ? teachers.map(teacherName).join(', ') : scalarDisplay(snapshot, 'prepod_id') },
    { key: 'period', label: 'Период', value: period || nonEmpty(snapshot.period_name) || '—' },
    { key: 'hoursLoad', label: 'Нагрузка', value: snapshot.hoursLoad == null ? '—' : `${displayValue(snapshot.hoursLoad)} ч/нед` },
    { key: 'weeks', label: 'Количество недель', value: displayValue(snapshot.weeks_count) },
    { key: 'audiences', label: 'Составы', value: audiences.length ? audiences.map(audienceName).join(', ') : '—' },
    { key: 'lessons', label: 'Количество занятий', value: String(lessons.length) },
    { key: 'planLoads', label: 'Связанные плановые нагрузки', value: String(planLoadCount) }
  ]

  if (event.entityType === 'Timetable') {
    return [
      { key: 'name', label: 'Название', value: nonEmpty(snapshot.name) ?? entityTitle(event) },
      { key: 'academicYear', label: 'Учебный год', value: displayValue(snapshot.academic_year) },
      { key: 'periodName', label: 'Период', value: displayValue(snapshot.period_name) },
      { key: 'dates', label: 'Даты', value: period || '—' },
      { key: 'status', label: 'Статус', value: displayValue(snapshot.status) }
    ]
  }

  return fields
}

function buildSummary(lessons: LessonChange[]): AuditSummary {
  const addedLessons = lessons.filter((item) => item.kind === 'added').length
  const removedLessons = lessons.filter((item) => item.kind === 'removed').length
  const changedLessonIds = new Set(
    lessons
      .filter((item) => item.kind !== 'added' && item.kind !== 'removed')
      .map((item) => item.lessonId ?? item.id)
  )
  const changedLessons = changedLessonIds.size
  const parts = [
    addedLessons ? `Добавлено ${addedLessons}` : '',
    removedLessons ? `удалено ${removedLessons}` : '',
    changedLessons ? `изменено ${changedLessons}` : ''
  ].filter(Boolean)
  return {
    addedLessons,
    removedLessons,
    changedLessons,
    text: parts.join(' · ')
  }
}

export function buildAuditPresentation(event: ScheduleAuditEvent): AuditPresentation {
  const before = parseSnapshot(event.beforeJson)
  const after = parseSnapshot(event.afterJson)
  const lessons = buildLessonChanges(asArray(before.lessons), asArray(after.lessons))
  const summary = buildSummary(lessons)

  return {
    title: entityTitle(event),
    subtitle: `${formatEventDate(event.occurredAt)} · ${event.actorLogin} · ${roleLabel(event.actorRoleCode)}`,
    reason: event.reason,
    operation: event.operation,
    summary: {
      ...summary,
      text: summary.text || (
        event.operation === 'CREATE'
          ? `Создано ${entityName(event)}`
          : event.operation === 'DELETE'
            ? `Удалено ${entityName(event)}`
            : 'Изменены параметры'
      )
    },
    mainFields: event.operation === 'UPDATE' || event.operation === 'ARCHIVE' || event.operation === 'SET_WORKING'
      ? buildMainFields(before, after)
      : [],
    teachers: event.operation === 'UPDATE'
      ? buildTeacherChanges(asArray(before.teachers), asArray(after.teachers))
      : [],
    audiences: event.operation === 'UPDATE'
      ? buildAudienceChanges(asArray(before.audiences), asArray(after.audiences))
      : [],
    templateSlots: event.operation === 'UPDATE'
      ? buildSlotChanges(asArray(before.template_slots), asArray(after.template_slots))
      : [],
    lessons,
    objectCard: event.operation === 'CREATE'
      ? buildObjectCard(after, event)
      : event.operation === 'DELETE'
        ? buildObjectCard(before, event)
        : []
  }
}

export function visibleLessonChanges(
  lessons: LessonChange[],
  limit = 10
): { items: LessonChange[]; remaining: number } {
  const safeLimit = Math.max(0, Math.trunc(limit))
  return {
    items: lessons.slice(0, safeLimit),
    remaining: Math.max(0, lessons.length - safeLimit)
  }
}
