export type PlanLoadKind = 'lecture' | 'seminar' | 'laboratory' | 'practice'

import type { PlanLoadResolutionState } from './plan-load-resolution'

export type PlanFlowCoverageStatus = 'uncovered' | 'partial' | 'covered' | 'not_applicable'
export type PlanFlowCoverageAlgorithm = 'group-based' | 'legacy'

export type PlanFlowListenerGroup = {
  groupId: number
  groupOwner: string
  groupName: string
  studentIds: number[]
  subPlanId: number
}

export type PlanFlowLoadCandidate = {
  nfirm: number
  timetableId: number
  educPlanId: number
  subPlanId: number
  subPlanName: string
  subPlanNum: number | null
  compTermId: number
  codOrderId: number
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  kind: PlanLoadKind
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  totalHours: number
  audienceId: number | null
  audienceName: string | null
  studentCount: number
  studentIds: number[]
  groupKeys: string[]
  groupStudentIds: number[]
  targetStudentIds: number[]
  listenerGroups: PlanFlowListenerGroup[]
  targetStudentCount: number
  plannedStudentHours: number | null
  coveredStudentHours: number | null
  coveragePercent: number | null
  coverageAlgorithm: PlanFlowCoverageAlgorithm
  legacyReason: string | null
  coverageDataError: boolean
  coveredHours: number
  requiredHours: number
  remainingHours: number
  coverageStatus: PlanFlowCoverageStatus
  linkedSeriesIds: number[]
  seriesAudienceAssignments: Array<{
    seriesId: number
    audienceId: number | null
  }>
  prepodId: number | null
  prepodName: string | null
  replacementKind: string
  resolutionState: PlanLoadResolutionState
  resolutionReason: string | null
  specialTreatmentId: number | null
  isSchedulable: boolean
  canCreateSeriesNow: boolean
  needsAudienceSelection: boolean
  notSchedulableReason: string | null
}

export type PlanFlowExistingSeries = {
  id: number
  name: string
  teacherName: string | null
  studentCount: number
  audienceNames: string[]
  audiences: Array<{
    id: number
    name: string
    memberCount: number
    groupCount: number
    groupIds: number[]
  }>
  plannedHours: number
  lessonsCount: number
  slotSummaries: Array<{
    dayOfWeek: number
    pairNumber: number | null
    startTime: string
    endTime: string
    roomName: string | null
  }>
}

export type PlanFlowCluster = {
  key: string
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  totalHours: number
  compatibilityLevel: 'exact' | 'recommended'
  loads: PlanFlowLoadCandidate[]
  subPlanCount: number
  groupCount: number
  sourceAudienceCount: number
  distinctStudentCount: number
  hasTeacherConflict: boolean
  hasAudienceMissing: boolean
  hasCoveredLoads: boolean
  existingSeries: PlanFlowExistingSeries[]
}

export type PlanFlowsPageData = {
  timetableId: number
  timetableName: string
  facultyId: number
  facultyName: string | null
  educPlanId: number
  educPlanName: string
  academicYearStart: number
  kurs: number
  semestr: number
  yearEnter: number
  numTerm: number
  clusters: PlanFlowCluster[]
  loads: PlanFlowLoadCandidate[]
  loadCount: number
}

export type CommonSeriesPlanLoadInput = {
  nfirm: number
  subPlanId: number
  compTermId: number
  codOrderId: number
  subjectId: number
  classTypeId: number
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  specialTreatmentId: number | null
  audienceId: number | null
  sourceAudienceIds?: number[]
  preserveWithoutAudience?: boolean
}

export type CreateCommonSeriesInput = {
  timetableId: number
  educPlanId: number
  academicYearStart: number
  kurs: number
  semestr: number
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  hoursPerWeek: number
  weeksCount: number
  prepodId?: number | null
  prepodName?: string | null
  planLoads: CommonSeriesPlanLoadInput[]
}

export type PlanFlowSeriesContext = {
  seriesId: number | null
  clusterKey: string
  compatibilityLevel: PlanFlowCluster['compatibilityLevel']
  originHref: string
  groupCount: number
  groups: Array<PlanFlowListenerGroup & { subPlanIds: number[] }>
  unavailableAudienceIds: number[]
  unavailableGroupIds: number[]
  loads: Array<Omit<CommonSeriesPlanLoadInput, 'audienceId'> & {
    subPlanName: string
    subPlanNum: number | null
    audienceId: number | null
    audienceName: string | null
    studentCount: number
    prepodId: number | null
    prepodName: string | null
    isSchedulable: boolean
    resolutionState?: PlanLoadResolutionState
    coverageStatus?: PlanFlowCoverageStatus
    linkedSeriesIds?: number[]
    seriesAudienceAssignments?: Array<{
      seriesId: number
      audienceId: number | null
    }>
  }>
}
