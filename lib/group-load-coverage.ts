export type GroupCoverageStatus = 'covered' | 'partial' | 'uncovered' | 'indeterminate'

export type GroupCoverageTarget = {
  groupId: number
  requiredHours: number
  /** Optional mutable headcount metadata; it never participates in coverage. */
  expectedCount?: number | null
  subgroupIds?: number[]
  subgroupsComplete?: boolean
}

export type GroupScheduleContribution = {
  lessonId: number
  groupId: number
  subgroupId?: number | null
  academicHours: number
}

export type GroupCoverageResult = {
  groupId: number
  requiredHours: number
  plannedHours: number
  actualHours: number | null
  coveredHours: number | null
  excessHours: number | null
  missingHours: number | null
  actualCoveragePercent: number | null
  completionPercent: number | null
  /** @deprecated Use coveredHours. */
  fulfilledHours: number | null
  status: GroupCoverageStatus
  partCoverage: Array<{
    subgroupId: number | null
    actualHours: number
    coveredHours: number
    excessHours: number
    missingHours: number
    actualCoveragePercent: number | null
    completionPercent: number | null
    /** @deprecated Use coveredHours. */
    fulfilledHours: number
  }>
}

export type GroupCoverageSummary = {
  requiredHours: number
  plannedHours: number
  actualHours: number | null
  coveredHours: number | null
  excessHours: number | null
  missingHours: number | null
  actualCoveragePercent: number | null
  completionPercent: number | null
  /** @deprecated Use coveredHours. */
  fulfilledHours: number | null
  /** @deprecated Use completionPercent. */
  coveragePercent: number | null
  status: GroupCoverageStatus
  groups: GroupCoverageResult[]
}

function positiveHours(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

function fulfilled(requiredHours: number, actualHours: number): number {
  return Math.min(requiredHours, actualHours)
}

/**
 * Диагностический расчёт покрытия по группам. Он не читает БД и пока не
 * подключён к рабочему плану, чтобы сравнить результат без изменения данных.
 */
export function calculateGroupLoadCoverage(input: {
  targets: Iterable<GroupCoverageTarget>
  contributions: Iterable<GroupScheduleContribution>
}): GroupCoverageSummary {
  const contributionsByGroup = new Map<number, Map<string, number>>()
  for (const contribution of input.contributions) {
    const groupId = Math.trunc(Number(contribution.groupId))
    const lessonId = Math.trunc(Number(contribution.lessonId))
    const hours = positiveHours(Number(contribution.academicHours))
    if (groupId <= 0 || lessonId <= 0 || hours <= 0) continue

    const subgroupId = contribution.subgroupId == null
      ? null
      : Math.trunc(Number(contribution.subgroupId))
    const key = `${lessonId}:${subgroupId ?? 'group'}`
    const groupContributions = contributionsByGroup.get(groupId) ?? new Map<string, number>()
    // Один Schedule может прийти по нескольким путям связи с составом;
    // повторное появление того же занятия не должно удваивать часы.
    groupContributions.set(key, Math.max(groupContributions.get(key) ?? 0, hours))
    contributionsByGroup.set(groupId, groupContributions)
  }

  const groups: GroupCoverageResult[] = []
  for (const target of input.targets) {
    const groupId = Math.trunc(Number(target.groupId))
    const requiredHours = positiveHours(Number(target.requiredHours))
    const subgroupIds = Array.from(new Set((target.subgroupIds ?? [])
      .map((id) => Math.trunc(Number(id)))
      .filter((id) => id > 0)))
    const groupContributions = contributionsByGroup.get(groupId) ?? new Map<string, number>()
    const commonHours = Array.from(groupContributions.entries())
      .filter(([key]) => key.endsWith(':group'))
      .reduce((sum, [, hours]) => sum + hours, 0)

    if (subgroupIds.length > 0 && target.subgroupsComplete === false) {
      groups.push({
        groupId,
        requiredHours,
        plannedHours: requiredHours,
        actualHours: null,
        coveredHours: null,
        fulfilledHours: null,
        excessHours: null,
        missingHours: null,
        actualCoveragePercent: null,
        completionPercent: null,
        status: 'indeterminate',
        partCoverage: []
      })
      continue
    }

    const partIds: Array<number | null> = subgroupIds.length > 0 ? subgroupIds : [null]
    const partCoverage = partIds.map((subgroupId) => {
      const subgroupHours = subgroupId == null
        ? 0
        : Array.from(groupContributions.entries())
          .filter(([key]) => key.endsWith(`:${subgroupId}`))
          .reduce((sum, [, hours]) => sum + hours, 0)
      const actualHours = commonHours + subgroupHours
      const coveredHours = fulfilled(requiredHours, actualHours)
      return {
        subgroupId,
        actualHours,
        coveredHours,
        fulfilledHours: coveredHours,
        excessHours: Math.max(0, actualHours - requiredHours),
        missingHours: Math.max(0, requiredHours - coveredHours),
        actualCoveragePercent: requiredHours > 0 ? Math.round((actualHours / requiredHours) * 100) : null,
        completionPercent: requiredHours > 0 ? Math.min(100, Math.round((coveredHours / requiredHours) * 100)) : null
      }
    })
    const coveredHours = Math.min(...partCoverage.map((part) => part.coveredHours))
    // For a parent with subgroups, raw actual hours are the greatest part-level
    // delivery. This preserves visible excess without counting one common lesson
    // once per subgroup.
    const actualHours = Math.max(...partCoverage.map((part) => part.actualHours))
    const excessHours = Math.max(...partCoverage.map((part) => part.excessHours))
    const missingHours = Math.max(0, requiredHours - coveredHours)
    const actualCoveragePercent = requiredHours > 0 ? Math.round((actualHours / requiredHours) * 100) : null
    const completionPercent = requiredHours > 0 ? Math.min(100, Math.round((coveredHours / requiredHours) * 100)) : null
    const status: GroupCoverageStatus = coveredHours <= 0 ? 'uncovered' : coveredHours < requiredHours ? 'partial' : 'covered'
    groups.push({
      groupId,
      requiredHours,
      plannedHours: requiredHours,
      actualHours,
      coveredHours,
      fulfilledHours: coveredHours,
      excessHours,
      missingHours,
      actualCoveragePercent,
      completionPercent,
      status,
      partCoverage
    })
  }

  const requiredHours = groups.reduce((sum, group) => sum + group.requiredHours, 0)
  if (groups.length === 0) {
    return {
      requiredHours: 0,
      plannedHours: 0,
      actualHours: null,
      coveredHours: null,
      fulfilledHours: null,
      excessHours: null,
      missingHours: null,
      actualCoveragePercent: null,
      completionPercent: null,
      coveragePercent: null,
      status: 'indeterminate',
      groups
    }
  }
  const hasIndeterminate = groups.some((group) => group.status === 'indeterminate')
  const actualHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.actualHours ?? 0), 0)
  const coveredHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.coveredHours ?? 0), 0)
  const excessHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.excessHours ?? 0), 0)
  const missingHours = hasIndeterminate || coveredHours == null ? null : Math.max(0, requiredHours - coveredHours)
  const actualCoveragePercent = actualHours == null || requiredHours <= 0 ? null : Math.round((actualHours / requiredHours) * 100)
  const completionPercent = coveredHours == null || requiredHours <= 0 ? null : Math.min(100, Math.round((coveredHours / requiredHours) * 100))
  const status: GroupCoverageStatus = hasIndeterminate
    ? 'indeterminate'
    : coveredHours == null || coveredHours <= 0
      ? 'uncovered'
      : coveredHours < requiredHours
        ? 'partial'
        : 'covered'

  return {
    requiredHours,
    plannedHours: requiredHours,
    actualHours,
    coveredHours,
    fulfilledHours: coveredHours,
    excessHours,
    missingHours,
    actualCoveragePercent,
    completionPercent,
    coveragePercent: completionPercent,
    status,
    groups
  }
}
