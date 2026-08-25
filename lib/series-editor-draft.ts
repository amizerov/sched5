export const SERIES_EDITOR_DRAFT_VERSION = 1 as const
export const SERIES_EDITOR_DRAFT_STORAGE_PREFIX = 'sched5.seriesEditorDraft.v1'

export type SeriesEditorDraftContext = {
  timetableId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  compTermId?: number | null
  subjectId?: number | null
  lessonTypeId?: number | null
  planFlowClusterKey?: string | null
}

export type SeriesEditorDraft = {
  version: typeof SERIES_EDITOR_DRAFT_VERSION
  savedAt: string
  selectedBellSchedule: number
  showBellGuides: boolean
  prepods: string[]
  prepodIds: Array<number | null>
  audiences: unknown[]
  groups: string[]
  groupIds: Array<number | null>
  groupStudentCounts: Array<number | null>
  auditoriya: string
  auditoriyaRoomId: number | null
  startWeek: number
  skipWeeks: number
  placements: unknown[]
  legacyWeekTemplate: unknown[][] | null
  planLoadAssignments: Record<string, unknown>
}

function positiveIntegerOrNull(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function nullableIntegerArray(value: unknown): Array<number | null> | null {
  if (!Array.isArray(value)) return null
  return value.map((item) => positiveIntegerOrNull(item))
}

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) return null
  return value.map((item) => item.trim())
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function buildSeriesEditorDraftStorageKey(context: SeriesEditorDraftContext): string | null {
  const timetableId = positiveIntegerOrNull(context.timetableId)
  const educPlanId = positiveIntegerOrNull(context.educPlanId)
  const clusterKey = String(context.planFlowClusterKey ?? '').trim()
  const compTermId = positiveIntegerOrNull(context.compTermId)
  const subjectId = positiveIntegerOrNull(context.subjectId)
  const lessonTypeId = positiveIntegerOrNull(context.lessonTypeId)

  if (timetableId == null && educPlanId == null) return null

  const scope = clusterKey
    ? `flow:${clusterKey}`
    : compTermId != null || subjectId != null
      ? `component:${compTermId ?? 'none'}:${subjectId ?? 'none'}:${lessonTypeId ?? 'none'}`
      : null

  if (!scope) return null

  return [
    SERIES_EDITOR_DRAFT_STORAGE_PREFIX,
    `timetable:${timetableId ?? 'none'}`,
    `plan:${educPlanId ?? 'none'}`,
    scope
  ].map(encodeURIComponent).join(':')
}

export function parseSeriesEditorDraft(raw: string | null): SeriesEditorDraft | null {
  if (!raw) return null

  try {
    const value: unknown = JSON.parse(raw)
    if (!isRecord(value) || value.version !== SERIES_EDITOR_DRAFT_VERSION) return null

    const prepods = stringArray(value.prepods)
    const prepodIds = nullableIntegerArray(value.prepodIds)
    const groups = stringArray(value.groups)
    const groupIds = nullableIntegerArray(value.groupIds)
    const groupStudentCounts = nullableIntegerArray(value.groupStudentCounts)
    const selectedBellSchedule = positiveIntegerOrNull(value.selectedBellSchedule)

    if (
      !prepods
      || !prepodIds
      || !groups
      || !groupIds
      || !groupStudentCounts
      || selectedBellSchedule == null
      || (typeof value.showBellGuides !== 'boolean' && typeof value.isFreeTimeGrid !== 'boolean')
      || !Array.isArray(value.audiences)
      || (!Array.isArray(value.placements) && !Array.isArray(value.weekTemplate))
      || !isRecord(value.planLoadAssignments)
      || typeof value.auditoriya !== 'string'
    ) return null

    return {
      version: SERIES_EDITOR_DRAFT_VERSION,
      savedAt: typeof value.savedAt === 'string' ? value.savedAt : '',
      selectedBellSchedule,
      showBellGuides: typeof value.showBellGuides === 'boolean'
        ? value.showBellGuides
        : !value.isFreeTimeGrid,
      prepods,
      prepodIds,
      audiences: value.audiences,
      groups,
      groupIds,
      groupStudentCounts,
      auditoriya: value.auditoriya,
      auditoriyaRoomId: positiveIntegerOrNull(value.auditoriyaRoomId),
      startWeek: Math.max(1, Number.isSafeInteger(Number(value.startWeek)) ? Number(value.startWeek) : 1),
      skipWeeks: Math.max(0, Number.isSafeInteger(Number(value.skipWeeks)) ? Number(value.skipWeeks) : 0),
      placements: Array.isArray(value.placements) ? value.placements : [],
      legacyWeekTemplate: Array.isArray(value.weekTemplate)
        ? value.weekTemplate.filter(Array.isArray) as unknown[][]
        : null,
      planLoadAssignments: value.planLoadAssignments
    }
  } catch {
    return null
  }
}
