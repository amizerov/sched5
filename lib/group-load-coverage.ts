export type GroupCoverageStatus = 'covered' | 'partial' | 'uncovered' | 'indeterminate'
export type CoverageCompleteness = 'complete' | 'incomplete' | 'invalid'
export type CoverageDiagnosticKind = 'incomplete-schedule' | 'data-error'

export type CoverageDiagnostic = {
  code: string
  kind: CoverageDiagnosticKind
  message: string
  groupId?: number | null
  audienceId?: number | null
  audienceName?: string | null
  audienceType?: string | null
}

export type GroupCoverageTarget = {
  groupId: number
  groupKey?: string
  requiredHours: number
  /** Optional mutable headcount metadata; it never participates in coverage. */
  expectedCount?: number | null
  subgroupIds?: number[]
  /** False means that the target subgroup set is not safe to evaluate. */
  subgroupsComplete?: boolean
}

export type GroupScheduleContribution = {
  lessonId: number
  groupId: number
  groupKey?: string
  subgroupId?: number | null
  academicHours: number
  cancelled?: boolean
  seriesId?: number | null
  audienceId?: number | null
  audienceIds?: number[]
}

export type GroupCoverageResult = {
  groupId: number
  groupKey?: string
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
  diagnostics: CoverageDiagnostic[]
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
  completeness: CoverageCompleteness
  diagnostics: CoverageDiagnostic[]
  groups: GroupCoverageResult[]
}

function positiveHours(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length
}

function fulfilled(requiredHours: number, actualHours: number): number {
  return Math.min(requiredHours, actualHours)
}

function incompleteSummary(
  diagnostics: CoverageDiagnostic[],
  targets: Iterable<GroupCoverageTarget> = []
): GroupCoverageSummary {
  const uniqueTargets = new Map<number | string, GroupCoverageTarget>()
  for (const target of targets) {
    const groupId = Math.trunc(Number(target.groupId))
    const key = target.groupKey ?? groupId
    if (groupId <= 0 || uniqueTargets.has(key)) continue
    uniqueTargets.set(key, target)
  }
  const groups = Array.from(uniqueTargets.values()).map((target) => ({
    groupId: Math.trunc(Number(target.groupId)),
    ...(target.groupKey ? { groupKey: target.groupKey } : {}),
    requiredHours: positiveHours(Number(target.requiredHours)),
    plannedHours: positiveHours(Number(target.requiredHours)),
    actualHours: null,
    coveredHours: null,
    fulfilledHours: null,
    excessHours: null,
    missingHours: null,
    actualCoveragePercent: null,
    completionPercent: null,
    status: 'indeterminate' as const,
    diagnostics: [],
    partCoverage: []
  }))
  const requiredHours = groups.reduce((sum, group) => sum + group.requiredHours, 0)
  return {
    requiredHours,
    plannedHours: requiredHours,
    actualHours: null,
    coveredHours: null,
    fulfilledHours: null,
    excessHours: null,
    missingHours: null,
    actualCoveragePercent: null,
    completionPercent: null,
    coveragePercent: null,
    status: 'indeterminate',
    completeness: 'incomplete',
    diagnostics,
    groups
  }
}

/**
 * Pure group/component coverage contract. It receives resolved target groups
 * and real Schedule contributions; it never reads student counts or Series
 * templates. Target resolution diagnostics are supplied by the caller.
 */
export function calculateGroupLoadCoverage(input: {
  targets: Iterable<GroupCoverageTarget>
  contributions: Iterable<GroupScheduleContribution>
  targetResolution?: {
    completeness: CoverageCompleteness
    diagnostics?: CoverageDiagnostic[]
  }
}): GroupCoverageSummary {
  const resolution = input.targetResolution
  const resolutionDiagnostics = resolution?.diagnostics ?? []
  if (resolution?.completeness === 'invalid') {
    return {
      ...incompleteSummary(resolutionDiagnostics, input.targets),
      completeness: 'invalid'
    }
  }
  if (resolution?.completeness === 'incomplete') return incompleteSummary(resolutionDiagnostics, input.targets)

  const contributionsByGroup = new Map<number | string, Map<string, number>>()
  for (const contribution of input.contributions) {
    if (contribution.cancelled) continue
    const groupId = Math.trunc(Number(contribution.groupId))
    const lessonId = Math.trunc(Number(contribution.lessonId))
    const hours = positiveHours(Number(contribution.academicHours))
    if (groupId <= 0 || lessonId <= 0 || hours <= 0) continue

    const subgroupId = contribution.subgroupId == null
      ? null
      : Math.trunc(Number(contribution.subgroupId))
    const key = `${lessonId}:${subgroupId ?? 'group'}`
    const groupKey = contribution.groupKey ?? groupId
    const groupContributions = contributionsByGroup.get(groupKey) ?? new Map<string, number>()
    // One Schedule can be reached through several audience relations.
    groupContributions.set(key, Math.max(groupContributions.get(key) ?? 0, hours))
    contributionsByGroup.set(groupKey, groupContributions)
  }

  const groups: GroupCoverageResult[] = []
  for (const target of input.targets) {
    const groupId = Math.trunc(Number(target.groupId))
    const requiredHours = positiveHours(Number(target.requiredHours))
    const subgroupIds = Array.from(new Set((target.subgroupIds ?? [])
      .map((id) => Math.trunc(Number(id)))
      .filter((id) => id > 0)))
    const groupContributions = contributionsByGroup.get(target.groupKey ?? groupId) ?? new Map<string, number>()
    const diagnostics: CoverageDiagnostic[] = []

    if (target.subgroupsComplete === false) {
      diagnostics.push({
        code: 'ambiguous-subgroup-division',
        kind: 'incomplete-schedule',
        groupId,
        message: `Невозможно определить однозначный вариант деления группы ${groupId}`
      })
      groups.push({
        groupId,
        ...(target.groupKey ? { groupKey: target.groupKey } : {}),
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
        diagnostics,
        partCoverage: []
      })
      continue
    }

    const commonHoursByLesson = new Map<string, number>()
    for (const [key, hours] of groupContributions) {
      if (key.endsWith(':group')) commonHoursByLesson.set(key, hours)
    }
    const commonHours = Array.from(commonHoursByLesson.values()).reduce((sum, hours) => sum + hours, 0)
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
        actualCoveragePercent: requiredHours > 0 ? roundPercent((actualHours / requiredHours) * 100) : null,
        completionPercent: requiredHours > 0 ? roundPercent((coveredHours / requiredHours) * 100) : null
      }
    })

    // For subgroups, each part is capped first and only then averaged. Common
    // group lessons are present in every relevant part but are counted once per
    // lesson within that part.
    const actualHours = average(partCoverage.map((part) => part.actualHours))
    const coveredHours = average(partCoverage.map((part) => part.coveredHours))
    const excessHours = average(partCoverage.map((part) => part.excessHours))
    const missingHours = average(partCoverage.map((part) => part.missingHours))
    const actualCoveragePercent = requiredHours > 0 ? roundPercent((actualHours / requiredHours) * 100) : null
    const completionPercent = requiredHours > 0 ? roundPercent((coveredHours / requiredHours) * 100) : null
    const status: GroupCoverageStatus = coveredHours <= 0
      ? 'uncovered'
      : coveredHours < requiredHours
        ? 'partial'
        : 'covered'
    groups.push({
      groupId,
      ...(target.groupKey ? { groupKey: target.groupKey } : {}),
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
      diagnostics,
      partCoverage
    })
  }

  if (groups.length === 0) {
    return incompleteSummary([{
      code: 'target-groups-not-defined',
      kind: 'incomplete-schedule',
      message: 'Целевые учебные группы не определены'
    }])
  }

  const requiredHours = groups.reduce((sum, group) => sum + group.requiredHours, 0)
  const hasIndeterminate = groups.some((group) => group.status === 'indeterminate')
  const diagnostics = [...resolutionDiagnostics, ...groups.flatMap((group) => group.diagnostics)]
  const actualHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.actualHours ?? 0), 0)
  const coveredHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.coveredHours ?? 0), 0)
  const excessHours = hasIndeterminate ? null : groups.reduce((sum, group) => sum + (group.excessHours ?? 0), 0)
  const missingHours = hasIndeterminate || coveredHours == null ? null : Math.max(0, requiredHours - coveredHours)
  const actualCoveragePercent = actualHours == null || requiredHours <= 0 ? null : roundPercent((actualHours / requiredHours) * 100)
  const completionPercent = coveredHours == null || requiredHours <= 0 ? null : roundPercent((coveredHours / requiredHours) * 100)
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
    completeness: hasIndeterminate ? 'incomplete' : 'complete',
    diagnostics,
    groups
  }
}
