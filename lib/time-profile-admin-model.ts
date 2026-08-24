export const TIME_PROFILE_DAYS = [0, 1, 2, 3, 4, 5] as const

export type TimeProfileDayOfWeek = typeof TIME_PROFILE_DAYS[number]
export type TimeProfileScopeKind = 'default' | 'exact'
export type TimeProfileDayMode = 'default' | 'schema' | 'no_guides'

export type TimeProfileDayInput = {
  dayOfWeek: number
  mode: TimeProfileDayMode
  bellSchemaId: number | null
}

export type TimeProfileMutationInput = {
  timetableId: number
  name: string
  scopeKind: TimeProfileScopeKind
  educationLevelId: number | null
  courseNo: number | null
  educationFormId: number | null
  defaultBellSchemaId: number | null
  days: TimeProfileDayInput[]
}

export type NormalizedTimeProfileInput = Omit<TimeProfileMutationInput, 'days'> & {
  days: Array<{
    dayOfWeek: TimeProfileDayOfWeek
    mode: TimeProfileDayMode
    bellSchemaId: number | null
  }>
}

export type TimeProfileInputValidation =
  | { success: true; value: NormalizedTimeProfileInput }
  | { success: false; message: string }

export type TimeProfileReferenceEvidence = {
  timetableExists: boolean
  educationLevelExists: boolean
  educationFormExists: boolean
  missingBellSchemaCount: number
}

export function validateTimeProfileReferenceEvidence(evidence: TimeProfileReferenceEvidence): string | null {
  if (!evidence.timetableExists) return 'Расписание не найдено.'
  if (!evidence.educationLevelExists) return 'Уровень образования не найден.'
  if (!evidence.educationFormExists) return 'Форма обучения не найдена.'
  if (evidence.missingBellSchemaCount !== 0) return 'Одна или несколько схем звонков не найдены.'
  return null
}

function positiveInteger(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

export function validateTimeProfileInput(input: TimeProfileMutationInput): TimeProfileInputValidation {
  const timetableId = positiveInteger(input.timetableId)
  if (!timetableId) return { success: false, message: 'Некорректное расписание.' }

  const name = String(input.name ?? '').trim()
  if (!name) return { success: false, message: 'Введите название профиля.' }
  if (name.length > 255) return { success: false, message: 'Название не должно быть длиннее 255 символов.' }

  if (input.scopeKind !== 'default' && input.scopeKind !== 'exact') {
    return { success: false, message: 'Выберите тип профиля.' }
  }

  const educationLevelId = input.educationLevelId == null ? null : positiveInteger(input.educationLevelId)
  const courseNo = input.courseNo == null ? null : positiveInteger(input.courseNo)
  const educationFormId = input.educationFormId == null ? null : positiveInteger(input.educationFormId)
  if (input.scopeKind === 'default') {
    if (input.educationLevelId != null || input.courseNo != null || input.educationFormId != null) {
      return { success: false, message: 'У профиля по умолчанию уровень, курс и форма должны быть пустыми.' }
    }
  } else {
    if (!educationLevelId || !courseNo || !educationFormId) {
      return { success: false, message: 'Для точного профиля укажите уровень образования, курс и форму обучения.' }
    }
    if (courseNo < 1 || courseNo > 6) {
      return { success: false, message: 'Курс должен быть от 1 до 6.' }
    }
  }

  const defaultBellSchemaId = input.defaultBellSchemaId == null
    ? null
    : positiveInteger(input.defaultBellSchemaId)
  if (input.defaultBellSchemaId != null && !defaultBellSchemaId) {
    return { success: false, message: 'Некорректная схема звонков по умолчанию.' }
  }

  if (!Array.isArray(input.days) || input.days.length !== TIME_PROFILE_DAYS.length) {
    return { success: false, message: 'Передайте настройки для всех шести учебных дней.' }
  }

  const seenDays = new Set<number>()
  const days: NormalizedTimeProfileInput['days'] = []
  for (const rawDay of input.days) {
    const dayOfWeek = Number(rawDay.dayOfWeek)
    if (!TIME_PROFILE_DAYS.includes(dayOfWeek as TimeProfileDayOfWeek) || seenDays.has(dayOfWeek)) {
      return { success: false, message: 'Настройки дней содержат неизвестный или повторяющийся день.' }
    }
    seenDays.add(dayOfWeek)

    if (!['default', 'schema', 'no_guides'].includes(rawDay.mode)) {
      return { success: false, message: 'Некорректный режим нормативной сетки дня.' }
    }
    const bellSchemaId = rawDay.bellSchemaId == null ? null : positiveInteger(rawDay.bellSchemaId)
    if (rawDay.mode === 'schema' && !bellSchemaId) {
      return { success: false, message: 'Для дневного переопределения выберите схему звонков.' }
    }
    if (rawDay.mode !== 'schema' && rawDay.bellSchemaId != null) {
      return { success: false, message: 'Схема дня допустима только для дневного переопределения.' }
    }
    days.push({
      dayOfWeek: dayOfWeek as TimeProfileDayOfWeek,
      mode: rawDay.mode,
      bellSchemaId: rawDay.mode === 'schema' ? bellSchemaId : null
    })
  }

  days.sort((left, right) => left.dayOfWeek - right.dayOfWeek)
  return {
    success: true,
    value: {
      timetableId,
      name,
      scopeKind: input.scopeKind,
      educationLevelId: input.scopeKind === 'exact' ? educationLevelId : null,
      courseNo: input.scopeKind === 'exact' ? courseNo : null,
      educationFormId: input.scopeKind === 'exact' ? educationFormId : null,
      defaultBellSchemaId,
      days
    }
  }
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export function buildTimeProfileDaysXml(days: NormalizedTimeProfileInput['days']): string {
  return `<days>${days
    .filter((day) => day.mode !== 'default')
    .map((day) => `<day dayOfWeek="${day.dayOfWeek}" mode="${escapeXml(day.mode)}"${day.bellSchemaId == null ? '' : ` bellSchemaId="${day.bellSchemaId}"`} />`)
    .join('')}</days>`
}
