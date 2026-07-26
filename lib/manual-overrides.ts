export const MANUAL_OVERRIDE_MASK = {
  TIME: 1,
  TEACHERS: 2,
  GROUPS: 4,
  ROOM: 8,
  DETAILS: 16,
  CANCELLED: 32
} as const

export const ALL_MANUAL_OVERRIDE_BITS = Object.values(MANUAL_OVERRIDE_MASK)
  .reduce((mask, bit) => mask | bit, 0)

export const ALL_INDIVIDUAL_CHANGE_BITS = ALL_MANUAL_OVERRIDE_BITS & ~MANUAL_OVERRIDE_MASK.CANCELLED

export type TemplateApplyMode = 'template-safe' | 'template-overwrite' | 'manual-list'

export interface ManualOverrideLesson {
  date: string
  startTime: string
  endTime: string
  subject: string
  lessonType: string
  prepods: string[]
  groups: string[]
  audienceIds?: number[]
  roomId?: number | null
  auditoriya: string
  comment?: string | null
  lockMask?: number
  isManualOverride?: boolean
  manualOverrideMask?: number
  manualOverrideAt?: string | null
  isCancelled?: boolean
}

function normalizedStrings(values: string[] | null | undefined): string[] {
  return (values ?? []).map((value) => String(value ?? '').trim()).filter(Boolean)
}

function sameStringArray(left: string[] | null | undefined, right: string[] | null | undefined): boolean {
  const a = normalizedStrings(left)
  const b = normalizedStrings(right)
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function normalizedNumbers(values: number[] | null | undefined): number[] {
  return [...(values ?? [])]
    .map(Number)
    .filter(Number.isFinite)
    .sort((left, right) => left - right)
}

function sameNumberArray(left: number[] | null | undefined, right: number[] | null | undefined): boolean {
  const a = normalizedNumbers(left)
  const b = normalizedNumbers(right)
  return a.length === b.length && a.every((value, index) => value === b[index])
}

/**
 * Returns only the fields that actually changed in an individual lesson.
 * A newly-created factual lesson has no template identity, so all fields are manual.
 */
export function getManualOverrideMask(
  previous: ManualOverrideLesson | null | undefined,
  next: ManualOverrideLesson
): number {
  // An additional factual lesson is an individual occurrence, but it is not a
  // cancelled planned occurrence. Cancellation is a separate state transition.
  if (!previous) return ALL_INDIVIDUAL_CHANGE_BITS

  let mask = 0
  if (previous.date !== next.date || previous.startTime !== next.startTime || previous.endTime !== next.endTime) {
    mask |= MANUAL_OVERRIDE_MASK.TIME
  }
  if (!sameStringArray(previous.prepods, next.prepods)) {
    mask |= MANUAL_OVERRIDE_MASK.TEACHERS
  }
  if (!sameStringArray(previous.groups, next.groups) || !sameNumberArray(previous.audienceIds, next.audienceIds)) {
    mask |= MANUAL_OVERRIDE_MASK.GROUPS
  }
  if ((previous.roomId ?? null) !== (next.roomId ?? null) || previous.auditoriya !== next.auditoriya) {
    mask |= MANUAL_OVERRIDE_MASK.ROOM
  }
  if (
    previous.subject !== next.subject
    || previous.lessonType !== next.lessonType
    || String(previous.comment ?? '') !== String(next.comment ?? '')
    || Number(previous.lockMask ?? 0) !== Number(next.lockMask ?? 0)
  ) {
    mask |= MANUAL_OVERRIDE_MASK.DETAILS
  }
  if (Boolean(previous.isCancelled) !== Boolean(next.isCancelled)) {
    mask |= MANUAL_OVERRIDE_MASK.CANCELLED
  }

  return mask
}

/**
 * Mirrors the safe-save rule used by the database synchronization:
 * any manually changed factual lesson is kept as one indivisible exception.
 * The bit mask explains what caused the exception; it is not permission to
 * overwrite the lesson's other factual fields.
 */
export function applyTemplateSavePolicy<T extends ManualOverrideLesson>(
  current: T,
  templateValues: Partial<T>,
  mode: TemplateApplyMode
): T {
  if (mode === 'manual-list') return { ...current }

  const isManual = Boolean(current.isManualOverride)
    || Number(current.manualOverrideMask ?? 0) > 0
    || Boolean(current.isCancelled)
  if (mode === 'template-safe' && isManual) {
    return {
      ...current,
      prepods: [...current.prepods],
      groups: [...current.groups],
      audienceIds: current.audienceIds ? [...current.audienceIds] : undefined
    }
  }

  return {
    ...current,
    ...templateValues,
    prepods: [...(templateValues.prepods ?? current.prepods)],
    groups: [...(templateValues.groups ?? current.groups)],
    audienceIds: templateValues.audienceIds
      ? [...templateValues.audienceIds]
      : (current.audienceIds ? [...current.audienceIds] : undefined),
    isManualOverride: false,
    manualOverrideMask: 0,
    manualOverrideAt: null,
    isCancelled: false
  }
}
