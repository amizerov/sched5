import type {
  ScheduleBoardAudienceContext,
  ScheduleBoardContextFilter,
  ScheduleBoardContextOption,
  ScheduleBoardData
} from '@/app/schedule/board/types'

export const EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER: ScheduleBoardContextFilter = {
  educationLevelId: null,
  educationFormId: null,
  courseNo: null,
  educPlanId: null
}

export type ScheduleBoardContextOptions = {
  educationLevels: ScheduleBoardContextOption[]
  educationForms: ScheduleBoardContextOption[]
  courses: ScheduleBoardContextOption[]
  educPlans: ScheduleBoardContextOption[]
}

function matches(
  row: ScheduleBoardAudienceContext,
  filter: Partial<ScheduleBoardContextFilter>
): boolean {
  return (filter.educationLevelId == null || row.educationLevelId === filter.educationLevelId)
    && (filter.educationFormId == null || row.educationFormId === filter.educationFormId)
    && (filter.courseNo == null || row.courseNo === filter.courseNo)
    && (filter.educPlanId == null || row.educPlanId === filter.educPlanId)
}

function options(
  rows: ScheduleBoardAudienceContext[],
  idOf: (row: ScheduleBoardAudienceContext) => number | null,
  nameOf: (row: ScheduleBoardAudienceContext) => string | null
): ScheduleBoardContextOption[] {
  const result = new Map<number, string>()
  for (const row of rows) {
    const id = idOf(row)
    if (id == null) continue
    const name = nameOf(row)?.trim() || String(id)
    if (!result.has(id)) result.set(id, name)
  }
  return Array.from(result, ([id, name]) => ({ id, name })).sort((left, right) =>
    left.name.localeCompare(right.name, 'ru', { numeric: true }) || left.id - right.id
  )
}

export function deriveScheduleBoardContextOptions(
  rows: ScheduleBoardAudienceContext[],
  filter: ScheduleBoardContextFilter
): ScheduleBoardContextOptions {
  const levelRows = rows
  const formRows = rows.filter((row) => matches(row, {
    educationLevelId: filter.educationLevelId
  }))
  const courseRows = formRows.filter((row) => matches(row, {
    educationFormId: filter.educationFormId
  }))
  const planRows = courseRows.filter((row) => matches(row, {
    courseNo: filter.courseNo
  }))

  return {
    educationLevels: options(levelRows, (row) => row.educationLevelId, (row) => row.educationLevelName),
    educationForms: options(formRows, (row) => row.educationFormId, (row) => row.educationFormName),
    courses: options(courseRows, (row) => row.courseNo, (row) => row.courseNo == null ? null : `${row.courseNo}-й курс`),
    educPlans: options(planRows, (row) => row.educPlanId, (row) => row.educPlanName)
  }
}

function contains(options: ScheduleBoardContextOption[], id: number | null): boolean {
  return id == null || options.some((option) => option.id === id)
}

export function normalizeScheduleBoardContextFilter(
  rows: ScheduleBoardAudienceContext[],
  filter: ScheduleBoardContextFilter
): ScheduleBoardContextFilter {
  let next = { ...filter }
  let available = deriveScheduleBoardContextOptions(rows, next)
  if (!contains(available.educationLevels, next.educationLevelId)) {
    next = { ...EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER }
  }
  available = deriveScheduleBoardContextOptions(rows, next)
  if (!contains(available.educationForms, next.educationFormId)) {
    next = { ...next, educationFormId: null, courseNo: null, educPlanId: null }
  }
  available = deriveScheduleBoardContextOptions(rows, next)
  if (!contains(available.courses, next.courseNo)) {
    next = { ...next, courseNo: null, educPlanId: null }
  }
  available = deriveScheduleBoardContextOptions(rows, next)
  if (!contains(available.educPlans, next.educPlanId)) {
    next = { ...next, educPlanId: null }
  }
  return next
}

export function filterScheduleBoardData(
  data: ScheduleBoardData,
  filter: ScheduleBoardContextFilter
): ScheduleBoardData {
  const active = Object.values(filter).some((value) => value != null)
  if (!active) return data

  const audienceIds = new Set(
    data.audienceContexts.filter((row) => matches(row, filter)).map((row) => row.audienceId)
  )
  const audiences = data.audiences.filter((audience) => audienceIds.has(audience.id))
  const studyGroups = (data.studyGroups ?? []).flatMap((group) => {
    const matchingAudienceIds = group.audienceIds.filter((audienceId) => audienceIds.has(audienceId))
    return matchingAudienceIds.length ? [{ ...group, audienceIds: matchingAudienceIds }] : []
  })
  const events = data.events.flatMap((event) => {
    const matchingAudiences = event.audiences.filter((audience) => audienceIds.has(audience.id))
    if (!matchingAudiences.length) return []
    return [{
      ...event,
      audienceId: matchingAudiences[0].id,
      audiences: matchingAudiences,
      studyGroups: (event.studyGroups ?? []).flatMap((group) => {
        const matchingAudienceIds = group.audienceIds.filter((audienceId) => audienceIds.has(audienceId))
        return matchingAudienceIds.length ? [{ ...group, audienceIds: matchingAudienceIds }] : []
      })
    }]
  })
  const unassignedItems = data.unassignedItems.flatMap((item) => {
    const matchingIndexes = item.audienceIds.flatMap((audienceId, index) =>
      audienceIds.has(audienceId) ? [index] : []
    )
    if (!matchingIndexes.length) return []
    return [{
      ...item,
      audienceIds: matchingIndexes.map((index) => item.audienceIds[index]),
      audienceNames: matchingIndexes.map((index) => item.audienceNames[index] ?? `Состав #${item.audienceIds[index]}`),
      audienceName: matchingIndexes.map((index) => item.audienceNames[index]).filter(Boolean).join(', ') || null,
      studyGroups: (item.studyGroups ?? []).flatMap((group) => {
        const matchingAudienceIds = group.audienceIds.filter((audienceId) => audienceIds.has(audienceId))
        return matchingAudienceIds.length ? [{ ...group, audienceIds: matchingAudienceIds }] : []
      })
    }]
  })

  return { ...data, audiences, studyGroups, events, unassignedItems }
}
