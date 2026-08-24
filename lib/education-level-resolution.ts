export const EDUCATION_LEVEL_NAMES = {
  1: 'Специалитет',
  2: 'Бакалавриат',
  3: 'Магистратура'
} as const

export type CanonicalEducationLevelId = keyof typeof EDUCATION_LEVEL_NAMES

export type SeriesTimeScope = {
  timetableId: number
  educationLevelId: CanonicalEducationLevelId
  courseNo: number
  educationFormId: number
}

export type EducationLevelResolution =
  | {
      status: 'resolved'
      educationLevelId: CanonicalEducationLevelId
      educationLevelName: string
      source: 'educ_plan_spec'
    }
  | {
      status: 'unresolved'
      educationLevelId: null
      educationLevelName: null
      reason:
        | 'plan_not_found'
        | 'main_subplan_not_found'
        | 'spec_not_found'
        | 'unsupported_combination'
        | 'no_recognized_level'
    }
  | {
      status: 'ambiguous'
      educationLevelId: null
      educationLevelName: null
      candidateLevelIds: CanonicalEducationLevelId[]
      reason: 'multiple_levels'
    }

export type EducPlanLevelEvidence = {
  planFound: boolean
  mainSubPlanFound: boolean
  combinations: Array<{
    planTypeId: number | null
    specTypeId: number | null
  }>
}

export function classifyEducationLevel(
  planTypeId: number | null,
  specTypeId: number | null
): CanonicalEducationLevelId | null {
  if ((planTypeId === 1 || planTypeId === 3) && specTypeId === 1) return 1
  if ((planTypeId === 1 || planTypeId === 3) && specTypeId === 2) return 2
  if (planTypeId === 2 && specTypeId === 2) return 3
  return null
}

export function resolveEducationLevelFromEvidence(
  evidence: EducPlanLevelEvidence,
  names: Partial<Record<CanonicalEducationLevelId, string>> = EDUCATION_LEVEL_NAMES
): EducationLevelResolution {
  if (!evidence.planFound) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_not_found' }
  }
  if (!evidence.mainSubPlanFound) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'main_subplan_not_found' }
  }
  if (evidence.combinations.length === 0 || evidence.combinations.every((item) => item.specTypeId == null)) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'spec_not_found' }
  }

  const classified = evidence.combinations.map((item) => classifyEducationLevel(item.planTypeId, item.specTypeId))
  const levelIds = Array.from(new Set(classified.filter((id): id is CanonicalEducationLevelId => id != null))).sort()

  if (levelIds.length === 0) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'no_recognized_level' }
  }
  if (classified.some((id) => id == null)) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'unsupported_combination' }
  }
  if (levelIds.length > 1) {
    return {
      status: 'ambiguous',
      educationLevelId: null,
      educationLevelName: null,
      candidateLevelIds: levelIds,
      reason: 'multiple_levels'
    }
  }

  const educationLevelId = levelIds[0]
  return {
    status: 'resolved',
    educationLevelId,
    educationLevelName: names[educationLevelId] ?? EDUCATION_LEVEL_NAMES[educationLevelId],
    source: 'educ_plan_spec'
  }
}

export type SeriesEducationLevelResolution =
  | {
      status: 'resolved'
      educationLevelId: CanonicalEducationLevelId
      educationLevelName: string
      source: 'series_plan_loads' | 'series_educ_plan_fallback'
    }
  | {
      status: 'unresolved'
      educationLevelId: null
      educationLevelName: null
      reason: 'series_not_found' | 'no_plan_source' | 'partial_level_resolution' | 'plan_level_unresolved'
    }
  | {
      status: 'ambiguous'
      educationLevelId: null
      educationLevelName: null
      candidateLevelIds: CanonicalEducationLevelId[]
      reason: 'mixed_education_levels' | 'plan_level_ambiguous'
    }

export function resolveSeriesLevelFromPlanResolutions(args: {
  seriesFound: boolean
  planLoadResolutions: EducationLevelResolution[]
  fallbackResolution?: EducationLevelResolution | null
}): SeriesEducationLevelResolution {
  if (!args.seriesFound) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'series_not_found' }
  }

  if (args.planLoadResolutions.length === 0) {
    const fallback = args.fallbackResolution
    if (!fallback) {
      return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'no_plan_source' }
    }
    if (fallback.status === 'resolved') {
      return { ...fallback, source: 'series_educ_plan_fallback' }
    }
    if (fallback.status === 'ambiguous') {
      return { ...fallback, reason: 'plan_level_ambiguous' }
    }
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_level_unresolved' }
  }

  const ambiguous = args.planLoadResolutions.find((item) => item.status === 'ambiguous')
  if (ambiguous?.status === 'ambiguous') {
    return { ...ambiguous, reason: 'plan_level_ambiguous' }
  }

  const resolved = args.planLoadResolutions.filter((item): item is Extract<EducationLevelResolution, { status: 'resolved' }> => item.status === 'resolved')
  const levelIds = Array.from(new Set(resolved.map((item) => item.educationLevelId))).sort()
  if (levelIds.length > 1) {
    return {
      status: 'ambiguous',
      educationLevelId: null,
      educationLevelName: null,
      candidateLevelIds: levelIds,
      reason: 'mixed_education_levels'
    }
  }
  if (resolved.length !== args.planLoadResolutions.length) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'partial_level_resolution' }
  }
  if (resolved.length === 0) {
    return { status: 'unresolved', educationLevelId: null, educationLevelName: null, reason: 'plan_level_unresolved' }
  }

  return {
    status: 'resolved',
    educationLevelId: resolved[0].educationLevelId,
    educationLevelName: resolved[0].educationLevelName,
    source: 'series_plan_loads'
  }
}

export type DraftEducationLevelResolution =
  | { status: 'match'; educationLevelId: CanonicalEducationLevelId; educationLevelName: string }
  | { status: 'mismatch'; educationLevelId: CanonicalEducationLevelId; educationLevelName: string; providedEducationLevelId: number }
  | { status: 'unresolved'; resolution: Extract<EducationLevelResolution, { status: 'unresolved' }> }
  | { status: 'ambiguous'; resolution: Extract<EducationLevelResolution, { status: 'ambiguous' }> }

export function resolveDraftLevelFromPlanResolution(
  planResolution: EducationLevelResolution,
  providedEducationLevelId: number | null
): DraftEducationLevelResolution {
  if (planResolution.status === 'unresolved') return { status: 'unresolved', resolution: planResolution }
  if (planResolution.status === 'ambiguous') return { status: 'ambiguous', resolution: planResolution }
  if (providedEducationLevelId !== planResolution.educationLevelId) {
    return {
      status: 'mismatch',
      educationLevelId: planResolution.educationLevelId,
      educationLevelName: planResolution.educationLevelName,
      providedEducationLevelId: providedEducationLevelId ?? 0
    }
  }
  return {
    status: 'match',
    educationLevelId: planResolution.educationLevelId,
    educationLevelName: planResolution.educationLevelName
  }
}
