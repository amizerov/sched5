export type GroupCoverageStatus = 'covered' | 'partial' | 'uncovered' | 'indeterminate'

export type GroupCoverageTarget = {
  groupId: number
  requiredHours: number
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
  actualHours: number | null
  fulfilledHours: number | null
  excessHours: number | null
  status: GroupCoverageStatus
  partCoverage: Array<{
    subgroupId: number | null
    actualHours: number
    fulfilledHours: number
    excessHours: number
  }>
}

export type GroupCoverageSummary = {
  requiredHours: number
  fulfilledHours: number | null
  excessHours: number | null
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
      groups.push({ groupId, requiredHours, actualHours: null, fulfilledHours: null, excessHours: null, status: 'indeterminate', partCoverage: [] })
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
      return { subgroupId, actualHours, fulfilledHours: fulfilled(requiredHours, actualHours), excessHours: Math.max(0, actualHours - requiredHours) }
    })
    const fulfilledHours = Math.min(...partCoverage.map((part) => part.fulfilledHours))
    const actualHours = Math.min(...partCoverage.map((part) => part.actualHours))
    const excessHours = Math.max(...partCoverage.map((part) => part.excessHours))
    const status: GroupCoverageStatus = fulfilledHours <= 0 ? 'uncovered' : fulfilledHours < requiredHours ? 'partial' : 'covered'
    groups.push({ groupId, requiredHours, actualHours, fulfilledHours, excessHours, status, partCoverage })
  }

  const requiredHours = groups.reduce((sum, group) => sum + group.requiredHours, 0)
  if (groups.length === 0) {
    return { requiredHours: 0, fulfilledHours: null, excessHours: null, coveragePercent: null, status: 'indeterminate', groups }
  }
  const hasIndeterminate = groups.some((group) => group.status === 'indeterminate')
  const fulfilledHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.fulfilledHours ?? 0), 0)
  const excessHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.excessHours ?? 0), 0)
  const coveragePercent = fulfilledHours == null || requiredHours <= 0 ? null : Math.round((fulfilledHours / requiredHours) * 100)
  const status: GroupCoverageStatus = hasIndeterminate
    ? 'indeterminate'
    : fulfilledHours == null || fulfilledHours <= 0
      ? 'uncovered'
      : fulfilledHours < requiredHours
        ? 'partial'
        : 'covered'

  return { requiredHours, fulfilledHours, excessHours, coveragePercent, status, groups }
}
