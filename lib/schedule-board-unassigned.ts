export type ScheduleBoardUnassignedStatus = 'unassigned' | 'blocked'

export type ScheduleBoardUnassignedItem = {
  key: string
  seriesId: number
  subjectName: string
  lessonType: string
  subPlanName: string
  audienceName: string | null
  audienceIds: number[]
  audienceNames: string[]
  studyGroups: Array<{
    id: number
    name: string
    studentCount: number
    audienceIds: number[]
  }>
  teacherName: string | null
  teacherIds: number[]
  teacherNames: string[]
  roomId: number | null
  roomName: string | null
  studentCount: number
  totalHours: number
  remainingHours: number
  coveragePercent: number
  status: ScheduleBoardUnassignedStatus
  reason: string | null
  canCreateSeriesNow: boolean
}

function normalizedHours(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100) / 100) : 0
}

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function parseIdsCsv(value: unknown): number[] {
  return Array.from(new Set(String(value ?? '')
    .split(',')
    .map((item) => positiveInteger(item.trim()))
    .filter((item): item is number => item != null)))
}

function parseNamesCsv(value: unknown): string[] {
  return Array.from(new Set(String(value ?? '')
    .split('||')
    .map((item) => item.trim())
    .filter(Boolean)))
}

function parseStudyGroups(value: unknown): ScheduleBoardUnassignedItem['studyGroups'] {
  const groups = new Map<number, ScheduleBoardUnassignedItem['studyGroups'][number]>()
  for (const item of String(value ?? '').split('||')) {
    const [rawId, rawName, rawCount, rawAudienceId] = item.split('~')
    const id = positiveInteger(rawId)
    const audienceId = positiveInteger(rawAudienceId)
    if (!id || !audienceId) continue
    const existing = groups.get(id)
    if (existing) {
      if (!existing.audienceIds.includes(audienceId)) existing.audienceIds.push(audienceId)
      continue
    }
    groups.set(id, {
      id,
      name: String(rawName ?? '').trim() || `Группа #${id}`,
      studentCount: Math.max(0, Math.trunc(Number(rawCount) || 0)),
      audienceIds: [audienceId]
    })
  }
  return Array.from(groups.values()).sort((left, right) =>
    left.name.localeCompare(right.name, 'ru', { numeric: true }) || left.id - right.id
  )
}

function firstText(values: string[]): string | null {
  return values.length ? values.join(', ') : null
}

function reasonFor(row: Record<string, unknown>, teacherIds: number[], audienceIds: number[]): string | null {
  const explicit = String(row.missing_reason ?? '').trim()
  if (explicit) return explicit
  const reasons: string[] = []
  if (!teacherIds.length) reasons.push('не выбран преподаватель')
  if (!audienceIds.length) reasons.push('не выбран состав слушателей')
  return reasons.length ? reasons.join('; ') : null
}

/**
 * Builds the dispatcher pool from already created Series that still have no
 * active SeriesSlot and no factual Schedule rows in the current working
 * timetable. Plan loads without Series deliberately do not enter this queue.
 */
export function buildScheduleBoardUnassignedItems(
  rows: Array<Record<string, unknown>>
): ScheduleBoardUnassignedItem[] {
  return rows.flatMap((row) => {
    const seriesId = positiveInteger(row.series_id)
    if (!seriesId) return []

    const teacherIds = parseIdsCsv(row.teacher_ids)
    const audienceIds = parseIdsCsv(row.audience_ids)
    const teacherNames = parseNamesCsv(row.teacher_names ?? row.teacher_name)
    const audienceNames = parseNamesCsv(row.audience_names ?? row.audience_name)
    const totalHours = normalizedHours(row.total_hours)
    const reason = reasonFor(row, teacherIds, audienceIds)
    const status: ScheduleBoardUnassignedStatus = reason ? 'blocked' : 'unassigned'

    return [{
      key: `series:${seriesId}`,
      seriesId,
      subjectName: String(row.subject_name ?? row.series_name ?? '').trim() || `Серия #${seriesId}`,
      lessonType: String(row.lesson_type ?? '').trim() || 'Занятие',
      subPlanName: String(row.subplan_name ?? '').trim() || 'Подплан не указан',
      audienceName: firstText(audienceNames),
      audienceIds,
      audienceNames,
      studyGroups: parseStudyGroups(row.study_groups),
      teacherName: firstText(teacherNames),
      teacherIds,
      teacherNames,
      roomId: positiveInteger(row.room_id),
      roomName: String(row.room_name ?? '').trim() || null,
      studentCount: Math.max(0, Math.trunc(Number(row.student_count) || 0)),
      totalHours,
      remainingHours: normalizedHours(row.remaining_hours || totalHours),
      coveragePercent: Math.max(0, Math.min(100, Math.round(Number(row.coverage_percent) || 0))),
      status,
      reason,
      canCreateSeriesNow: false
    }]
  }).sort((left, right) => {
    const statusOrder = { unassigned: 0, blocked: 1 }
    return statusOrder[left.status] - statusOrder[right.status]
      || left.subjectName.localeCompare(right.subjectName, 'ru', { numeric: true })
      || left.lessonType.localeCompare(right.lessonType, 'ru', { numeric: true })
      || left.subPlanName.localeCompare(right.subPlanName, 'ru', { numeric: true })
      || left.seriesId - right.seriesId
  })
}
