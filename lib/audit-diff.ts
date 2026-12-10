export type AuditDiffEntry = {
  path: string
  before: unknown
  after: unknown
}

const ignoredKeys = new Set([
  'row_version',
  'updated_at'
])

const fieldLabels: Record<string, string> = {
  id: 'ID',
  name: 'Название',
  description: 'Описание',
  timetable_id: 'Расписание',
  educplan_id: 'Учебный план',
  subplan_id: 'Подплан',
  subject_id: 'Предмет',
  prepod_id: 'Основной преподаватель',
  classType_id: 'Тип занятия',
  hoursLoad: 'Нагрузка',
  weeks_count: 'Количество недель',
  start_date: 'Дата начала занятия',
  end_date: 'Дата окончания занятия',
  bellSchema_id: 'Схема звонков',
  kurs: 'Курс',
  type_business_id: 'Вид нагрузки',
  educ_year_start: 'Год начала обучения',
  teachers: 'Преподаватели',
  audiences: 'Составы слушателей',
  template_slots: 'Слоты шаблона',
  lessons: 'Занятия',
  day_of_week: 'День недели',
  slot_index: 'Номер слота',
  paraNum_id: 'Пара',
  para_num: 'Номер пары',
  paraNum: 'Номер пары',
  time_override: 'Индивидуальное время',
  start_time: 'Время начала',
  end_time: 'Время окончания',
  room_id: 'Аудитория',
  room_name: 'Название аудитории',
  start_week: 'Начальная неделя',
  end_week: 'Конечная неделя',
  skip_weeks: 'Пропуск недель',
  comment: 'Комментарий',
  is_active: 'Активен',
  startDt: 'Начало занятия',
  endDt: 'Окончание занятия',
  is_manual_override: 'Изменено вручную',
  manual_override_mask: 'Маска ручных изменений',
  manual_override_at: 'Время ручного изменения',
  lock_mask: 'Закрепление размещения',
  audience_id: 'Состав',
  role_type: 'Роль состава',
  is_inherited: 'Унаследован',
  academic_year: 'Учебный год',
  period_type: 'Тип периода',
  period_name: 'Семестр',
  status: 'Статус',
  is_working: 'Рабочее расписание',
  working_selected_at: 'Назначено рабочим',
  facultet_id: 'Факультет'
}

const identityKeys = [
  'id',
  'schedule_id',
  'prepod_id',
  'audience_id'
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value)
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}

function parseSnapshot(value: string | null): unknown {
  if (!value) return null
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

function itemIdentity(value: unknown): string | null {
  if (!isRecord(value)) return null
  for (const key of identityKeys) {
    const identity = value[key]
    if (identity != null && String(identity).trim()) return `${key}=${String(identity)}`
  }
  return null
}

function displaySegment(segment: string): string {
  const identityMatch = segment.match(/^(.+?)=(.+)$/)
  if (identityMatch) {
    const [, key, value] = identityMatch
    if (key === 'id' || key === 'schedule_id') return `ID ${value}`
    return `${fieldLabels[key] ?? key} ${value}`
  }
  return fieldLabels[segment] ?? segment
}

function displayPath(segments: string[]): string {
  return segments.map(displaySegment).join(' · ')
}

function compareArrays(
  before: unknown[],
  after: unknown[],
  path: string[],
  result: AuditDiffEntry[]
): void {
  const beforeIdentities = before.map(itemIdentity)
  const afterIdentities = after.map(itemIdentity)
  const canMatchByIdentity = [...beforeIdentities, ...afterIdentities].every(Boolean)
    && new Set(beforeIdentities).size === beforeIdentities.length
    && new Set(afterIdentities).size === afterIdentities.length

  if (!canMatchByIdentity) {
    if (!sameValue(before, after)) {
      result.push({ path: displayPath(path), before, after })
    }
    return
  }

  const beforeMap = new Map(before.map((item, index) => [beforeIdentities[index]!, item]))
  const afterMap = new Map(after.map((item, index) => [afterIdentities[index]!, item]))
  const identities = Array.from(new Set([...beforeMap.keys(), ...afterMap.keys()]))
    .sort((left, right) => left.localeCompare(right, 'ru', { numeric: true }))

  for (const identity of identities) {
    const left = beforeMap.get(identity)
    const right = afterMap.get(identity)
    const itemPath = [...path, identity]
    if (left === undefined || right === undefined) {
      result.push({
        path: displayPath(itemPath),
        before: left ?? null,
        after: right ?? null
      })
      continue
    }
    compareValues(left, right, itemPath, result)
  }
}

function compareValues(
  before: unknown,
  after: unknown,
  path: string[],
  result: AuditDiffEntry[]
): void {
  if (sameValue(before, after)) return

  if (Array.isArray(before) && Array.isArray(after)) {
    compareArrays(before, after, path, result)
    return
  }

  if (isRecord(before) && isRecord(after)) {
    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)]))
      .filter((key) => !ignoredKeys.has(key))
      .sort((left, right) => left.localeCompare(right, 'ru'))
    for (const key of keys) {
      compareValues(before[key], after[key], [...path, key], result)
    }
    return
  }

  result.push({
    path: displayPath(path),
    before: before ?? null,
    after: after ?? null
  })
}

export function buildAuditDiff(beforeJson: string | null, afterJson: string | null): AuditDiffEntry[] {
  if (!beforeJson || !afterJson) return []
  const before = parseSnapshot(beforeJson)
  const after = parseSnapshot(afterJson)
  const result: AuditDiffEntry[] = []
  compareValues(before, after, [], result)
  return result
}
