import type {
  CoverageCompleteness,
  CoverageDiagnostic,
  GroupCoverageTarget,
  GroupScheduleContribution
} from './group-load-coverage'

export type CoverageContextLoad = {
  loadId: number
  facultyId: number
  educPlanId: number
  subPlanId: number
  requiredHours: number
}

export type CoverageAudienceRow = {
  audienceId: number
  audienceType: string
  parentAudienceId?: number | null
  partParentAudienceId?: number | null
  planId?: number | null
  subPlanId?: number | null
  groupId?: number | null
  expectedCount?: number | null
  /** Stable local academic-group identity when no external NewStud mapping exists. */
  localGroupId?: number | null
  planIds?: number[]
  subPlanIds?: number[]
  groupIds?: number[]
}

export type CoverageSeriesAudienceRow = {
  seriesId: number
  audienceId: number
  loadId?: number | null
}

export type CoverageScheduleRow = {
  scheduleId: number
  seriesId: number
  audienceIds?: number[]
  academicHours: number
  cancelled?: boolean
}

export type ResolvedCoverageInput = {
  targets: GroupCoverageTarget[]
  contributions: GroupScheduleContribution[]
  audienceGroups: Array<{ audienceId: number; groupIds: number[] }>
  completeness: CoverageCompleteness
  diagnostics: CoverageDiagnostic[]
}

function id(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function positiveHours(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0
}

function diagnostic(code: string, kind: CoverageDiagnostic['kind'], message: string, groupId?: number): CoverageDiagnostic {
  return { code, kind, message, ...(groupId == null ? {} : { groupId }) }
}

/**
 * Resolves the normative groups from local Audience relations. It deliberately
 * does not read AudienceMember, NewStud or created Series to discover targets.
 */
export function resolveGroupCoverageInput(input: {
  load: CoverageContextLoad
  audiences: CoverageAudienceRow[]
  seriesAudiences: CoverageSeriesAudienceRow[]
  schedules: CoverageScheduleRow[]
}): ResolvedCoverageInput {
  const diagnostics: CoverageDiagnostic[] = []
  const audienceById = new Map<number, CoverageAudienceRow>()
  for (const row of input.audiences) {
    const audienceId = id(row.audienceId)
    if (!audienceId) continue
    const existing = audienceById.get(audienceId)
    if (!existing) {
      audienceById.set(audienceId, row)
      continue
    }
    // AudiencePlan/AudienceSubplan are N:1 from the audience and the SQL
    // adapter may therefore return several rows for one local composition.
    // Keep every relation instead of letting the last row hide the others.
    const planIds = new Set([...(existing.planIds ?? []), ...(existing.planId == null ? [] : [existing.planId]), ...(row.planIds ?? []), ...(row.planId == null ? [] : [row.planId])])
    const subPlanIds = new Set([...(existing.subPlanIds ?? []), ...(existing.subPlanId == null ? [] : [existing.subPlanId]), ...(row.subPlanIds ?? []), ...(row.subPlanId == null ? [] : [row.subPlanId])])
    const groupIds = new Set([
      ...(existing.groupIds ?? []),
      ...(existing.groupId == null ? [] : [existing.groupId]),
      ...(existing.localGroupId == null ? [] : [existing.localGroupId]),
      ...(row.groupIds ?? []),
      ...(row.groupId == null ? [] : [row.groupId]),
      ...(row.localGroupId == null ? [] : [row.localGroupId])
    ])
    audienceById.set(audienceId, {
      ...existing,
      planIds: Array.from(planIds),
      subPlanIds: Array.from(subPlanIds),
      groupIds: Array.from(groupIds)
    })
  }

  const childrenByParent = new Map<number, number[]>()
  for (const row of input.audiences) {
    const childId = id(row.audienceId)
    const parentId = id(row.partParentAudienceId ?? row.parentAudienceId)
    if (!childId || !parentId) continue
    const children = childrenByParent.get(parentId) ?? []
    children.push(childId)
    childrenByParent.set(parentId, children)
  }

  const targetsByGroup = new Map<number, GroupCoverageTarget>()
  const addTarget = (groupId: number, subgroupId?: number | null) => {
    const current = targetsByGroup.get(groupId) ?? {
      groupId,
      requiredHours: Math.max(0, input.load.requiredHours),
      subgroupIds: [],
      subgroupsComplete: true
    }
    if (subgroupId && !current.subgroupIds?.includes(subgroupId)) current.subgroupIds?.push(subgroupId)
    targetsByGroup.set(groupId, current)
  }

  const resolvedGroupIds = (audience: CoverageAudienceRow): number[] => {
    const sourceGroupIds = audience.groupIds?.length
      ? audience.groupIds
      : [audience.groupId ?? audience.localGroupId]
    return sourceGroupIds.map(id).filter((value): value is number => value != null)
  }

  const addAudience = (audienceId: number, seen = new Set<number>()) => {
    if (seen.has(audienceId)) return
    seen.add(audienceId)
    const audience = audienceById.get(audienceId)
    if (!audience) {
      diagnostics.push(diagnostic('missing-audience-reference', 'data-error', `Состав ${audienceId} не найден`))
      return
    }
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') return
    if (type === 'group') {
      const groupIds = resolvedGroupIds(audience)
      if (groupIds.length) for (const groupId of groupIds) addTarget(groupId)
      else diagnostics.push(diagnostic('group-id-missing', 'data-error', `У учебной группы-состава ${audienceId} отсутствует group_id`))
      return
    }
    if (type === 'subgroup') {
      const parentId = id(audience.parentAudienceId)
      const parent = parentId == null ? null : audienceById.get(parentId)
      const parentGroupIds = parent ? resolvedGroupIds(parent) : []
      if (!parentId || !parent || String(parent.audienceType).toLowerCase() !== 'group' || parentGroupIds.length === 0) {
        diagnostics.push(diagnostic('invalid-subgroup-parent', 'data-error', `Подгруппа ${audienceId} не имеет корректного родителя типа group`))
        return
      }
      const groupIds = parentGroupIds
      const subgroupIds = resolvedGroupIds(audience)
      if (groupIds.length && subgroupIds.length) {
        for (const groupId of groupIds) for (const subgroupId of subgroupIds) addTarget(groupId, subgroupId)
      }
      else diagnostics.push(diagnostic('subgroup-id-missing', 'data-error', `У подгруппы-состава ${audienceId} отсутствует group_id`))
      return
    }
    if (type === 'stream') {
      const children = childrenByParent.get(audienceId) ?? []
      if (children.length === 0) {
        diagnostics.push(diagnostic('stream-without-groups', 'incomplete-schedule', `Поток ${audienceId} не содержит учебных групп`))
        return
      }
      for (const childId of children) addAudience(childId, new Set(seen))
    }
  }

  const audienceGroupsById = new Map<number, number[]>()
  const resolveAudienceGroups = (audienceId: number, seen = new Set<number>()): number[] => {
    if (seen.has(audienceId)) return []
    seen.add(audienceId)
    const audience = audienceById.get(audienceId)
    if (!audience) return []
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') return []
    if (type === 'group') return resolvedGroupIds(audience)
    if (type === 'subgroup') {
      const parentId = id(audience.parentAudienceId)
      const parent = parentId == null ? null : audienceById.get(parentId)
      return parent ? resolvedGroupIds(parent) : []
    }
    if (type !== 'stream') return []

    return Array.from(new Set(
      (childrenByParent.get(audienceId) ?? []).flatMap((childId) => resolveAudienceGroups(childId, new Set(seen)))
    ))
  }

  const audienceGroups = Array.from(audienceById.keys()).map((audienceId) => ({
    audienceId,
    groupIds: resolveAudienceGroups(audienceId)
  }))

  for (const audience of input.audiences) {
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') continue
    const planIds = audience.planIds?.length ? audience.planIds : [audience.planId]
    const subPlanIds = audience.subPlanIds?.length ? audience.subPlanIds : [audience.subPlanId]
    const planMatches = planIds.some((value) => Number(value) === input.load.educPlanId)
    const subPlanMatches = subPlanIds.some((value) => Number(value) === input.load.subPlanId)
    if (!planMatches || !subPlanMatches) continue
    addAudience(audience.audienceId)
  }

  if (targetsByGroup.size === 0 && diagnostics.length === 0) {
    diagnostics.push(diagnostic('target-groups-not-defined', 'incomplete-schedule', 'Целевые учебные группы для нагрузки ещё не сформированы'))
  }

  const targetGroups = Array.from(targetsByGroup.values())
  const targetIds = new Set(targetGroups.map((target) => target.groupId))
  const seriesById = new Map<number, number[]>()
  for (const row of input.seriesAudiences) {
    const seriesId = id(row.seriesId)
    const audienceId = id(row.audienceId)
    if (!seriesId || !audienceId) continue
    const series = seriesById.get(seriesId) ?? []
    if (!series.includes(audienceId)) series.push(audienceId)
    seriesById.set(seriesId, series)
  }

  const contributions: GroupScheduleContribution[] = []
  const contributionsByKey = new Map<string, GroupScheduleContribution>()
  for (const schedule of input.schedules) {
    const scheduleId = id(schedule.scheduleId)
    const seriesId = id(schedule.seriesId)
    if (!scheduleId || !seriesId || schedule.cancelled) continue
    // An explicitly empty schedule-level composition is meaningful: it must
    // not silently inherit the Series template. Omitted audienceIds means the
    // adapter has no schedule-level rows and may use the series relation.
    const audienceIds = schedule.audienceIds != null
      ? schedule.audienceIds
      : seriesById.get(seriesId) ?? []
    for (const audienceId of audienceIds) {
      const audience = audienceById.get(audienceId)
      if (!audience || String(audience.audienceType).toLowerCase() === 'virtual') continue
      const groupIds = new Set<number>()
      const subgroupIds = new Map<number, number | null>()
      const visit = (currentId: number, seen = new Set<number>()) => {
        if (seen.has(currentId)) return
        seen.add(currentId)
        const current = audienceById.get(currentId)
        if (!current) return
        const type = String(current.audienceType).toLowerCase()
        if (type === 'group') {
          for (const groupId of resolvedGroupIds(current)) subgroupIds.set(groupId, null)
        } else if (type === 'subgroup') {
          const parent = id(current.parentAudienceId)
          const parentAudience = parent == null ? null : audienceById.get(parent)
          const parentGroupIds = parentAudience ? resolvedGroupIds(parentAudience) : []
          for (const subgroupId of resolvedGroupIds(current)) {
            for (const groupId of parentGroupIds) subgroupIds.set(groupId, subgroupId)
          }
        } else if (type === 'stream') {
          for (const childId of childrenByParent.get(currentId) ?? []) visit(childId, new Set(seen))
        }
      }
      visit(audienceId)
      for (const [groupId, subgroupId] of subgroupIds) {
        if (!targetIds.has(groupId)) continue
        const key = `${scheduleId}:${groupId}:${subgroupId ?? 'group'}`
        const existingContribution = contributionsByKey.get(key)
        if (existingContribution) {
          existingContribution.audienceIds = Array.from(new Set([...(existingContribution.audienceIds ?? []), audienceId]))
          continue
        }
        const contribution = {
          lessonId: scheduleId,
          groupId,
          subgroupId,
          academicHours: positiveHours(schedule.academicHours),
          seriesId,
          audienceId,
          audienceIds: [audienceId]
        }
        contributionsByKey.set(key, contribution)
        contributions.push(contribution)
      }
    }
  }

  const completeness: CoverageCompleteness = diagnostics.some((item) => item.kind === 'data-error')
    ? 'invalid'
    : diagnostics.length > 0 ? 'incomplete' : 'complete'
  return { targets: targetGroups, contributions, audienceGroups, completeness, diagnostics }
}
