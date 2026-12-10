export type PlanLoadResolutionState =
  | 'schedulable'
  | 'student_choice'
  | 'functional_replacement'
  | 'replacement'
  | 'technical_placeholder'
  | 'not_schedulable'

export type PlanLoadResolutionInput = {
  substitute: number | null
  specialTreatmentId: number | null
  subjectOrderSubst: number | boolean | null
  supProperty: number | null
  subjectId?: number | null
}

export type PlanLoadResolution = {
  state: PlanLoadResolutionState
  requiresClarification: boolean
  isSchedulable: boolean
  reason: string | null
}

function numeric(value: unknown): number {
  if (value === true) return 1
  if (value === false || value == null) return 0
  const result = Number(value)
  return Number.isFinite(result) ? result : 0
}

export function classifyPlanLoadResolution(load: PlanLoadResolutionInput): PlanLoadResolution {
  if (numeric(load.supProperty) === 55) {
    return { state: 'technical_placeholder', requiresClarification: true, isSchedulable: false, reason: 'Техническая или служебная компонента учебного плана' }
  }
  if (numeric(load.substitute) === 1 && numeric(load.specialTreatmentId) === 9) {
    return { state: 'student_choice', requiresClarification: true, isSchedulable: false, reason: 'Межфакультетский курс выбирается студентом. Требуется конкретная выбранная дисциплина' }
  }
  if (numeric(load.substitute) === 1) {
    return { state: 'student_choice', requiresClarification: true, isSchedulable: false, reason: 'Требуется выбрать конкретную дисциплину' }
  }
  if (numeric(load.substitute) === 2) {
    return { state: 'functional_replacement', requiresClarification: true, isSchedulable: false, reason: 'Компонента является функциональной заменой и должна быть конкретизирована' }
  }
  if (numeric(load.subjectOrderSubst) !== 0) {
    return { state: 'replacement', requiresClarification: true, isSchedulable: false, reason: 'Строка учебного плана является заменяемой' }
  }
  return { state: 'schedulable', requiresClarification: false, isSchedulable: true, reason: null }
}

export function resolutionStateToReplacementKind(state: PlanLoadResolutionState): string {
  if (state === 'student_choice') return 'STUDENT_CHOICE'
  if (state === 'functional_replacement') return 'FUNCTIONAL_REPLACEMENT'
  if (state === 'replacement') return 'REPLACEMENT'
  if (state === 'technical_placeholder') return 'TECHNICAL_PLACEHOLDER'
  if (state === 'not_schedulable') return 'NOT_SCHEDULABLE'
  return 'NONE'
}

export function getPlanLoadCreationError(resolution: PlanLoadResolution): string | null {
  if (resolution.isSchedulable) return null
  return `Нельзя создать занятие: ${resolution.reason?.toLocaleLowerCase('ru-RU') ?? 'компонента не предназначена для создания занятия'}`
}
