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
  subjectId?: number | null
  requiredHours: number
}

export type CoverageAudienceRow = {
  audienceId: number
  audienceType: string
  subjectId?: number | null
  audienceName?: string | null
  audienceShortName?: string | null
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

export type CoverageAudienceRelation = {
  parentAudienceId: number
  childAudienceId: number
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

function audienceLabel(audience: CoverageAudienceRow | undefined, type: string): string {
  const name = String(audience?.audienceName ?? '').trim() || String(audience?.audienceShortName ?? '').trim()
  if (name) return name
  return type === 'stream' ? 'Поток без названия' : type === 'group' ? 'Учебная группа без названия' : `Состав без названия`
}

function diagnostic(
  code: string,
  kind: CoverageDiagnostic['kind'],
  message: string,
  options: { groupId?: number; audienceId?: number; audience?: CoverageAudienceRow } = {}
): CoverageDiagnostic {
  const audienceType = options.audience ? String(options.audience.audienceType).toLowerCase() : undefined
  return {
    code,
    kind,
    message,
    ...(options.groupId == null ? {} : { groupId: options.groupId }),
    ...(options.audienceId == null ? {} : { audienceId: options.audienceId }),
    ...(options.audience == null ? {} : {
      audienceName: audienceLabel(options.audience, audienceType ?? ''),
      audienceType: options.audience.audienceType
    })
  }
}

/**
 * Resolves the normative groups from local Audience relations. It deliberately
 * does not read AudienceMember, NewStud or created Series to discover targets.
 */
export function resolveGroupCoverageInput(input: {
  load: CoverageContextLoad
  audiences: CoverageAudienceRow[]
  audienceRelations?: CoverageAudienceRelation[]
  audienceRelationsLoaded?: boolean
  /** Normative groups known from the load's study-plan context. */
  targetGroupIds?: number[]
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
  const relationRows = input.audienceRelations ?? input.audiences.flatMap((row) => {
    const childId = id(row.audienceId)
    const parentId = id(row.partParentAudienceId ?? row.parentAudienceId)
    return childId && parentId ? [{ parentAudienceId: parentId, childAudienceId: childId }] : []
  })
  for (const relation of relationRows) {
    const childId = id(relation.childAudienceId)
    const parentId = id(relation.parentAudienceId)
    if (!childId || !parentId) continue
    const children = childrenByParent.get(parentId) ?? []
    if (!children.includes(childId)) children.push(childId)
    childrenByParent.set(parentId, children)
  }

  const targetsByGroup = new Map<number, GroupCoverageTarget>()
  const isAudienceInLoad = (
    audience: CoverageAudienceRow,
    allowSharedGroup = false,
    allowAssignedAudience = false
  ): boolean => {
    const type = String(audience.audienceType).toLowerCase()
    if (allowAssignedAudience || (allowSharedGroup && type === 'group')) return true
    return input.load.subjectId == null
      || audience.subjectId == null
      || Number(audience.subjectId) === Number(input.load.subjectId)
  }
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

  const addAudience = (
    audienceId: number,
    seen = new Set<number>(),
    allowSharedGroup = false,
    allowAssignedAudience = false
  ) => {
    if (seen.has(audienceId)) return
    seen.add(audienceId)
    const audience = audienceById.get(audienceId)
    if (!audience) {
      diagnostics.push(diagnostic('missing-audience-reference', 'data-error', 'Связанный состав не найден', { audienceId }))
      return
    }
    if (!isAudienceInLoad(audience, allowSharedGroup, allowAssignedAudience)) return
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') return
    if (type === 'group') {
      const groupIds = resolvedGroupIds(audience)
      if (groupIds.length) for (const groupId of groupIds) addTarget(groupId)
      else diagnostics.push(diagnostic('group-id-missing', 'data-error', `У ${audienceLabel(audience, type)} не определён идентификатор учебной группы`, { audienceId, audience }))
      return
    }
    if (type === 'subgroup') {
      const parentId = id(audience.parentAudienceId)
      const parent = parentId == null ? null : audienceById.get(parentId)
      const parentGroupIds = parent ? resolvedGroupIds(parent) : []
      if (!parentId || !parent || String(parent.audienceType).toLowerCase() !== 'group' || parentGroupIds.length === 0) {
        diagnostics.push(diagnostic('invalid-subgroup-parent', 'data-error', `${audienceLabel(audience, type)} не имеет корректного родителя типа group`, { audienceId, audience }))
        return
      }
      const groupIds = parentGroupIds
      const subgroupIds = resolvedGroupIds(audience)
      if (groupIds.length && subgroupIds.length) {
        for (const groupId of groupIds) for (const subgroupId of subgroupIds) addTarget(groupId, subgroupId)
      }
      else diagnostics.push(diagnostic('subgroup-id-missing', 'data-error', `У ${audienceLabel(audience, type)} не определён идентификатор`, { audienceId, audience }))
      return
    }
    if (type === 'stream') {
      const children = childrenByParent.get(audienceId) ?? []
      const groupIds = resolvedGroupIds(audience)
      if (children.length === 0 && groupIds.length === 0) {
        const label = audienceLabel(audience, type)
        const relationsLoaded = input.audienceRelationsLoaded !== false
        diagnostics.push(diagnostic(
          relationsLoaded ? 'stream-empty' : 'audience-relations-not-loaded',
          relationsLoaded ? 'incomplete-schedule' : 'data-error',
          relationsLoaded
            ? `Не удалось сопоставить учебные группы потока «${label}»: состав пуст`
            : `Не удалось сопоставить учебные группы потока «${label}»: связи состава не загружены`,
          { audienceId, audience }
        ))
        return
      }
      for (const childId of children) {
        // SQL also supplies the direct group ids derived from AudiencePart. If
        // a child object is absent from the scoped Audience rows, that derived
        // id still represents a valid local group and must not turn the stream
        // into an unrelated missing-audience error.
        if (audienceById.has(childId) || !groupIds.includes(childId)) {
          addAudience(childId, new Set(seen), true)
        }
      }
      for (const groupId of groupIds) addTarget(groupId)
    }
  }

  const assignedAudienceIds = new Set(
    input.seriesAudiences
      .map((item) => id(item.audienceId))
      .filter((audienceId): audienceId is number => audienceId != null)
  )
  const audienceGroupsById = new Map<number, number[]>()
  const resolveAudienceGroups = (
    audienceId: number,
    seen = new Set<number>(),
    allowSharedGroup = false,
    allowAssignedAudience = false
  ): number[] => {
    if (seen.has(audienceId)) return []
    seen.add(audienceId)
    const audience = audienceById.get(audienceId)
    if (!audience) return []
    if (!isAudienceInLoad(audience, allowSharedGroup, allowAssignedAudience)) return []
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
      [
        ...resolvedGroupIds(audience),
        ...(childrenByParent.get(audienceId) ?? []).flatMap((childId) => resolveAudienceGroups(childId, new Set(seen), true, allowAssignedAudience))
      ]
    ))
  }

  const audienceGroups = Array.from(audienceById.keys()).map((audienceId) => ({
    audienceId,
    groupIds: resolveAudienceGroups(audienceId, new Set(), false, assignedAudienceIds.has(audienceId))
  }))

  for (const audience of input.audiences) {
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') continue
    const planIds = audience.planIds?.length ? audience.planIds : [audience.planId]
    const subPlanIds = audience.subPlanIds?.length ? audience.subPlanIds : [audience.subPlanId]
    const planMatches = planIds.some((value) => Number(value) === input.load.educPlanId)
    const subPlanMatches = subPlanIds.some((value) => Number(value) === input.load.subPlanId)
    if (!planMatches || !subPlanMatches) continue
    const isAssignedToLoad = assignedAudienceIds.has(audience.audienceId)
    if (!isAudienceInLoad(audience, false, isAssignedToLoad)) continue
    addAudience(audience.audienceId, new Set(), false, isAssignedToLoad)
  }

  // The listener list is a separate source identity space. It can be used for
  // an entirely unscheduled load, where there are no contributions that could
  // accidentally match a local Audience.id. Once a Series or Schedule exists,
  // an unresolved mapping must remain indeterminate instead of being merged by
  // numeric coincidence.
  if (targetsByGroup.size === 0 && input.seriesAudiences.length === 0 && input.schedules.length === 0) {
    for (const groupId of new Set((input.targetGroupIds ?? []).map(id).filter((value): value is number => value != null))) {
      addTarget(groupId)
    }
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
      const visit = (
        currentId: number,
        seen = new Set<number>(),
        allowSharedGroup = false,
        allowAssignedAudience = false
      ) => {
        if (seen.has(currentId)) return
        seen.add(currentId)
        const current = audienceById.get(currentId)
        if (!current) return
        if (!isAudienceInLoad(current, allowSharedGroup, allowAssignedAudience)) return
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
          for (const groupId of resolvedGroupIds(current)) subgroupIds.set(groupId, null)
          for (const childId of childrenByParent.get(currentId) ?? []) visit(childId, new Set(seen), true, allowAssignedAudience)
        }
      }
      visit(audienceId, new Set(), false, assignedAudienceIds.has(audienceId))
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
