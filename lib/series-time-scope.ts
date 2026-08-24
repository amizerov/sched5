import type {
  CanonicalEducationLevelId,
  EducationLevelResolution,
  SeriesEducationLevelResolution,
  SeriesTimeScope
} from './education-level-resolution'

export type SeriesEducationalPlanSource = 'plan_load' | 'series_plan'

export function selectSeriesEducationalPlanSet(
  planLoadIds: number[],
  seriesPlanId: number | null
): { source: SeriesEducationalPlanSource | null; planIds: number[] } {
  const normalizedPlanLoadIds = Array.from(new Set(planLoadIds
    .map((id) => Number(id))
    .filter((id) => Number.isInteger(id) && id > 0))).sort((a, b) => a - b)
  if (normalizedPlanLoadIds.length > 0) return { source: 'plan_load', planIds: normalizedPlanLoadIds }
  const fallback = Number(seriesPlanId)
  if (Number.isInteger(fallback) && fallback > 0) return { source: 'series_plan', planIds: [fallback] }
  return { source: null, planIds: [] }
}

export type EducationFormResolution =
  | { status: 'resolved'; educationFormId: number }
  | { status: 'unresolved'; educationFormId: null; reason: 'plan_not_found' | 'form_not_found' | 'partial_form_resolution' }
  | { status: 'ambiguous'; educationFormId: null; candidateFormIds: number[]; reason: 'mixed_education_forms' }

export function resolveEducationFormFromPlans(
  plans: Array<{ planFound: boolean; educationFormId: number | null }>
): EducationFormResolution {
  if (plans.length === 0) {
    return { status: 'unresolved', educationFormId: null, reason: 'plan_not_found' }
  }
  const formIds = Array.from(new Set(plans
    .map((plan) => plan.educationFormId)
    .filter((id): id is number => id != null && Number.isInteger(id) && id > 0))).sort((a, b) => a - b)
  if (plans.some((plan) => !plan.planFound || plan.educationFormId == null)) {
    return { status: 'unresolved', educationFormId: null, reason: 'partial_form_resolution' }
  }
  if (formIds.length > 1) {
    return { status: 'ambiguous', educationFormId: null, candidateFormIds: formIds, reason: 'mixed_education_forms' }
  }
  if (formIds.length === 0) {
    return { status: 'unresolved', educationFormId: null, reason: 'form_not_found' }
  }
  return { status: 'resolved', educationFormId: formIds[0] }
}

export type SeriesTimeScopeWarning =
  | 'course_mismatch'
  | 'course_derived'
  | 'missing_course'
  | 'missing_timetable'
  | 'missing_education_level'
  | 'partial_level_resolution'
  | 'mixed_education_levels'
  | 'missing_education_form'
  | 'partial_form_resolution'
  | 'mixed_education_forms'
  | 'series_plan_fallback'

type ScopeSources = {
  timetable: 'series'
  educationLevel: SeriesEducationalPlanSource
  course: 'series' | 'derived'
  educationForm: SeriesEducationalPlanSource
}

export type SeriesTimeScopeResolution =
  | { status: 'resolved'; scope: SeriesTimeScope; sources: ScopeSources; warnings: SeriesTimeScopeWarning[] }
  | {
      status: 'unresolved'
      scope: null
      warnings: SeriesTimeScopeWarning[]
      reason: 'series_not_found' | 'missing_timetable' | 'missing_education_level' | 'partial_level_resolution' | 'missing_education_form' | 'partial_form_resolution' | 'missing_course'
    }
  | {
      status: 'ambiguous'
      scope: null
      warnings: SeriesTimeScopeWarning[]
      reason: 'mixed_education_levels' | 'mixed_education_forms' | 'multiple_courses'
    }

export type SeriesTimeScopeEvidence = {
  seriesFound: boolean
  timetableId: number | null
  timetableExists: boolean
  educationalPlanSource: SeriesEducationalPlanSource | null
  educationLevel: SeriesEducationLevelResolution
  educationForm: EducationFormResolution
  operationalCourseNo: number | null
  derivedCourseNos: number[]
}

function positiveInt(value: unknown): number | null {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

function levelFailureReason(resolution: SeriesEducationLevelResolution): {
  status: 'unresolved' | 'ambiguous'
  reason: 'missing_education_level' | 'partial_level_resolution' | 'mixed_education_levels'
  warning: SeriesTimeScopeWarning
} | null {
  if (resolution.status === 'resolved') return null
  if (resolution.status === 'ambiguous') {
    return { status: 'ambiguous', reason: 'mixed_education_levels', warning: 'mixed_education_levels' }
  }
  if (resolution.reason === 'partial_level_resolution') {
    return { status: 'unresolved', reason: 'partial_level_resolution', warning: 'partial_level_resolution' }
  }
  return { status: 'unresolved', reason: 'missing_education_level', warning: 'missing_education_level' }
}

export function resolveSeriesTimeScopeFromEvidence(evidence: SeriesTimeScopeEvidence): SeriesTimeScopeResolution {
  const warnings: SeriesTimeScopeWarning[] = []
  if (!evidence.seriesFound) return { status: 'unresolved', scope: null, warnings, reason: 'series_not_found' }

  const timetableId = positiveInt(evidence.timetableId)
  if (!timetableId || !evidence.timetableExists) {
    return { status: 'unresolved', scope: null, warnings: ['missing_timetable'], reason: 'missing_timetable' }
  }

  if (evidence.educationalPlanSource === 'series_plan') warnings.push('series_plan_fallback')

  const levelFailure = levelFailureReason(evidence.educationLevel)
  if (levelFailure) {
    warnings.push(levelFailure.warning)
    return { status: levelFailure.status, scope: null, warnings, reason: levelFailure.reason } as SeriesTimeScopeResolution
  }

  if (evidence.educationForm.status === 'ambiguous') {
    warnings.push('mixed_education_forms')
    return { status: 'ambiguous', scope: null, warnings, reason: 'mixed_education_forms' }
  }
  if (evidence.educationForm.status === 'unresolved') {
    const partial = evidence.educationForm.reason === 'partial_form_resolution'
    const warning = partial ? 'partial_form_resolution' : 'missing_education_form'
    warnings.push(warning)
    return { status: 'unresolved', scope: null, warnings, reason: warning }
  }

  const derivedCourses = Array.from(new Set(evidence.derivedCourseNos
    .map(positiveInt)
    .filter((course): course is number => course != null))).sort((a, b) => a - b)
  const operationalCourse = positiveInt(evidence.operationalCourseNo)
  let courseNo: number
  let courseSource: 'series' | 'derived'
  if (operationalCourse) {
    courseNo = operationalCourse
    courseSource = 'series'
    if (derivedCourses.some((course) => course !== operationalCourse)) warnings.push('course_mismatch')
  } else if (derivedCourses.length === 1) {
    courseNo = derivedCourses[0]
    courseSource = 'derived'
    warnings.push('course_derived')
  } else if (derivedCourses.length > 1) {
    return { status: 'ambiguous', scope: null, warnings, reason: 'multiple_courses' }
  } else {
    warnings.push('missing_course')
    return { status: 'unresolved', scope: null, warnings, reason: 'missing_course' }
  }

  const source = evidence.educationalPlanSource
  if (!source) {
    warnings.push('missing_education_level')
    return { status: 'unresolved', scope: null, warnings, reason: 'missing_education_level' }
  }

  return {
    status: 'resolved',
    scope: {
      timetableId,
      educationLevelId: evidence.educationLevel.educationLevelId as CanonicalEducationLevelId,
      courseNo,
      educationFormId: evidence.educationForm.educationFormId
    },
    sources: {
      timetable: 'series',
      educationLevel: source,
      course: courseSource,
      educationForm: source
    },
    warnings
  }
}

export type DraftTimeScopeResolution =
  | { status: 'resolved'; scope: SeriesTimeScope; warnings: [] }
  | { status: 'mismatch'; scope: null; field: 'education_level' | 'education_form'; expectedId: number; providedId: number | null }
  | { status: 'unresolved'; scope: null; reason: 'missing_timetable' | 'invalid_course' | 'missing_education_level' | 'missing_education_form' }
  | { status: 'ambiguous'; scope: null; reason: 'mixed_education_levels' }

export function resolveDraftTimeScopeFromEvidence(args: {
  timetableId: number | null
  timetableExists: boolean
  courseNo: number | null
  educationLevelId: number | null
  educationFormId: number | null
  canonicalEducationLevel: EducationLevelResolution
  canonicalEducationForm: EducationFormResolution
}): DraftTimeScopeResolution {
  const timetableId = positiveInt(args.timetableId)
  if (!timetableId || !args.timetableExists) return { status: 'unresolved', scope: null, reason: 'missing_timetable' }
  const courseNo = positiveInt(args.courseNo)
  if (!courseNo) return { status: 'unresolved', scope: null, reason: 'invalid_course' }
  if (args.canonicalEducationLevel.status === 'ambiguous') return { status: 'ambiguous', scope: null, reason: 'mixed_education_levels' }
  if (args.canonicalEducationLevel.status === 'unresolved') return { status: 'unresolved', scope: null, reason: 'missing_education_level' }
  if (args.canonicalEducationLevel.educationLevelId !== positiveInt(args.educationLevelId)) {
    return {
      status: 'mismatch', scope: null, field: 'education_level',
      expectedId: args.canonicalEducationLevel.educationLevelId, providedId: positiveInt(args.educationLevelId)
    }
  }
  if (args.canonicalEducationForm.status !== 'resolved') return { status: 'unresolved', scope: null, reason: 'missing_education_form' }
  if (args.canonicalEducationForm.educationFormId !== positiveInt(args.educationFormId)) {
    return {
      status: 'mismatch', scope: null, field: 'education_form',
      expectedId: args.canonicalEducationForm.educationFormId, providedId: positiveInt(args.educationFormId)
    }
  }
  return {
    status: 'resolved',
    scope: {
      timetableId,
      educationLevelId: args.canonicalEducationLevel.educationLevelId,
      courseNo,
      educationFormId: args.canonicalEducationForm.educationFormId
    },
    warnings: []
  }
}
