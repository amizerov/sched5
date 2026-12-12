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
  externalGroups?: NewStudCoverageGroup[]
  hasUnqualifiedExternalGroup?: boolean
}

export type NewStudCoverageGroup = {
  facultyId: number
  groupOwner: string
  groupId: number
}

export function newStudCoverageGroupKey(group: NewStudCoverageGroup): string {
  return `newstud:group:${JSON.stringify([group.facultyId, group.groupOwner, group.groupId])}`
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
  audienceGroups: Array<{ audienceId: number; groupIds: number[]; groupKeys: Array<number | string> }>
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
  externalTargets?: NewStudCoverageGroup[]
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
      groupIds: Array.from(groupIds),
      externalGroups: [...(existing.externalGroups ?? []), ...(row.externalGroups ?? [])],
      hasUnqualifiedExternalGroup: existing.hasUnqualifiedExternalGroup || row.hasUnqualifiedExternalGroup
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

  const targetsByGroup = new Map<number | string, GroupCoverageTarget>()
  const isAudienceInLoad = (
    audience: CoverageAudienceRow,
    allowSharedGroup = false
  ): boolean => {
    const type = String(audience.audienceType).toLowerCase()
    if (allowSharedGroup && type === 'group') return true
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
    allowSharedGroup = false
  ) => {
    if (seen.has(audienceId)) return
    seen.add(audienceId)
    const audience = audienceById.get(audienceId)
    if (!audience) {
      diagnostics.push(diagnostic('missing-audience-reference', 'data-error', 'Связанный состав не найден', { audienceId }))
      return
    }
    if (!isAudienceInLoad(audience, allowSharedGroup)) return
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

  for (const audience of input.audiences) {
    const type = String(audience.audienceType).toLowerCase()
    if (type === 'virtual') continue
    const planIds = audience.planIds?.length ? audience.planIds : [audience.planId]
    const subPlanIds = audience.subPlanIds?.length ? audience.subPlanIds : [audience.subPlanId]
    const planMatches = planIds.some((value) => Number(value) === input.load.educPlanId)
    const subPlanMatches = subPlanIds.some((value) => Number(value) === input.load.subPlanId)
    if (!planMatches || !subPlanMatches) continue
    if (!isAudienceInLoad(audience)) continue
    addAudience(audience.audienceId)
  }

  if (targetsByGroup.size === 0 && diagnostics.length === 0) {
    for (const group of input.externalTargets ?? []) {
      const groupKey = newStudCoverageGroupKey(group)
      targetsByGroup.set(groupKey, { groupId: group.groupId, groupKey, requiredHours: input.load.requiredHours })
    }
  }

  if (targetsByGroup.size === 0 && diagnostics.length === 0) {
    diagnostics.push(diagnostic('target-groups-not-defined', 'incomplete-schedule', 'Целевые учебные группы для нагрузки ещё не сформированы'))
  }

  const targetGroups = Array.from(targetsByGroup.values())
  const localGroupsByExternalKey = new Map<string, Set<number>>()
  for (const audience of audienceById.values()) {
    if (audience.audienceType.toLowerCase() !== 'group') continue
    for (const group of audience.externalGroups ?? []) {
      const key = newStudCoverageGroupKey(group)
      const matches = localGroupsByExternalKey.get(key) ?? new Set<number>()
      for (const groupId of resolvedGroupIds(audience)) matches.add(groupId)
      localGroupsByExternalKey.set(key, matches)
    }
  }
  const membershipByAudience = new Map<number, Array<{ groupId: number; groupKey?: string; subgroupId: number | null }>>()
  function resolveMembership(audienceId: number) {
    const cached = membershipByAudience.get(audienceId)
    if (cached) return cached
    const members = new Map<string, { groupId: number; groupKey?: string; subgroupId: number | null }>()
    const add = (groupId: number, subgroupId: number | null, groupKey?: string) => {
      members.set(JSON.stringify([groupKey ?? groupId, subgroupId]), { groupId, subgroupId, ...(groupKey ? { groupKey } : {}) })
    }
    const visit = (currentId: number, seen: Set<number>) => {
      if (seen.has(currentId)) return
      seen.add(currentId)
      const current = audienceById.get(currentId)
      if (!current) return
      const type = current.audienceType.toLowerCase()
      if (type === 'group') {
        const external = (current.externalGroups ?? []).filter((group) => targetsByGroup.has(newStudCoverageGroupKey(group)))
        if (external.length > 0) {
          for (const group of external) add(group.groupId, null, newStudCoverageGroupKey(group))
        } else {
          for (const groupId of resolvedGroupIds(current)) add(groupId, null)
        }
      } else if (type === 'stream') {
        for (const groupId of resolvedGroupIds(current)) add(groupId, null)
        const children = childrenByParent.get(currentId) ?? []
        if (children.length === 0) {
          for (const group of current.externalGroups ?? []) {
            const key = newStudCoverageGroupKey(group)
            const matches = localGroupsByExternalKey.get(key)
            if (targetsByGroup.has(key)) {
              add(group.groupId, null, key)
            } else if (matches?.size === 1) {
              for (const groupId of matches) add(groupId, null)
            } else {
              add(group.groupId, null, key)
            }
          }
        }
        for (const childId of children) visit(childId, seen)
      } else if (type === 'subgroup') {
        const parent = audienceById.get(current.parentAudienceId ?? 0)
        if (parent?.audienceType.toLowerCase() !== 'group') return
        for (const subgroupId of resolvedGroupIds(current)) {
          for (const groupId of resolvedGroupIds(parent)) add(groupId, subgroupId)
        }
      }
    }
    visit(audienceId, new Set())
    const result = Array.from(members.values())
    membershipByAudience.set(audienceId, result)
    return result
  }
  const audienceGroups = Array.from(audienceById.keys(), (audienceId) => {
    const members = resolveMembership(audienceId)
    return {
      audienceId,
      groupIds: Array.from(new Set(members.map((member) => member.groupId))),
      groupKeys: Array.from(new Set(members.map((member) => member.groupKey ?? member.groupId)))
    }
  })
  const seriesById = new Map<number, number[]>()
  const usedAudiences = new Set<number>()
  for (const row of input.seriesAudiences) {
    const seriesId = id(row.seriesId)
    const audienceId = id(row.audienceId)
    if (!seriesId || !audienceId) continue
    const series = seriesById.get(seriesId) ?? []
    if (!series.includes(audienceId)) series.push(audienceId)
    seriesById.set(seriesId, series)
    usedAudiences.add(audienceId)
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
      usedAudiences.add(audienceId)
      for (const member of resolveMembership(audienceId)) {
        const groupKey = member.groupKey ?? member.groupId
        if (!targetsByGroup.has(groupKey)) continue
        const key = JSON.stringify([scheduleId, groupKey, member.subgroupId])
        const existingContribution = contributionsByKey.get(key)
        if (existingContribution) {
          existingContribution.audienceIds = Array.from(new Set([...(existingContribution.audienceIds ?? []), audienceId]))
          continue
        }
        const contribution = {
          lessonId: scheduleId,
          ...member,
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
  // Composition diagnostics describe a missing contribution, not a missing norm.
  for (const audienceId of usedAudiences) {
    const audience = audienceById.get(audienceId)
    if (audience?.audienceType.toLowerCase() !== 'stream' || !audience.hasUnqualifiedExternalGroup
      || (childrenByParent.get(audienceId)?.length ?? 0) > 0) continue
    diagnostics.push(diagnostic(
      'stream-external-group-owner-missing',
      'data-error',
      `Для исторического потока «${audienceLabel(audience, 'stream')}» не указан владелец внешней группы`,
      { audienceId, audience }
    ))
  }
  return { targets: targetGroups, contributions, audienceGroups, completeness, diagnostics }
}
