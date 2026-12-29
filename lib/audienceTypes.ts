export type AudienceType = 'group' | 'subgroup' | 'stream' | 'virtual'
export type AudienceScopeType = 'faculty' | 'plan' | 'subject' | 'timetable' | 'series'
export type AudienceSplitKind = 'lecture_stream' | 'seminar_group' | 'lab_group' | 'subgroup' | 'small_group' | 'elective_group'

export type AudienceSeverity = 'info' | 'warning' | 'error'

export interface AudienceSourceSummary {
  id: number
  audienceId: number
  sourceSystem: string
  sourceEntity: string
  sourceKey: string
  lastSyncAt: string | null
  syncHash: string | null
}

export interface AudienceGroupBinding {
  groupId: number
  groupName: string
  studentCount: number | null
}

export interface AudienceMemberSummary {
  id: number
  audienceId: number
  studentId: number
  entrantId: number
  label: string
  studiesNum: string | null
  fullName: string | null
  membershipType: string | null
  validFrom: string | null
  validTo: string | null
  createdAt: string | null
  updatedAt: string | null
  sourceGroupId: number | null
  sourceGroupName: string | null
  isManual: boolean
  isCurrent: boolean
}

export interface AudiencePartSummary {
  id: number
  parentAudienceId: number
  childAudienceId: number
  childAudienceName: string
  childAudienceType: AudienceType
  partRole: string | null
  sortOrder: number | null
  createdAt: string | null
}

export interface AudienceCheckSummary {
  id: number
  seriesId: number
  audienceId: number
  checkType: string
  severity: AudienceSeverity
  message: string
  detailsJson: string | null
  createdAt: string | null
}

export type AudienceEducationContextStatus = 'single' | 'mixed' | 'unknown'

export interface AudienceEducationContextValue {
  id: number
  name: string
}

export interface AudienceEducationContextPlan {
  sourceType: 'plan' | 'subplan' | 'group'
  sourceId: number | null
  audienceId: number
  nfirm: number
  planId: number
  planName: string | null
  subplanId: number | null
  subplanName: string | null
  subplanNumber?: number | null
  formId: number | null
  formName: string | null
  levelId: number | null
  levelName: string | null
}

export interface DerivedAudienceEducationContext {
  educationFormId: number | null
  educationLevelId: number | null
  formStatus: AudienceEducationContextStatus
  levelStatus: AudienceEducationContextStatus
  forms: AudienceEducationContextValue[]
  levels: AudienceEducationContextValue[]
  plans: AudienceEducationContextPlan[]
  warnings: string[]
}

export type AudienceOverlapKind = 'exact' | 'strong' | 'partial'

export interface AudienceSeriesUsageSummary {
  seriesId: number
  name: string
  subjectName: string | null
  lessonType: string
  timetableId: number | null
  timetableName: string | null
  commonMemberCount?: number
}

export interface AudienceOverlapSummary {
  audienceId: number
  name: string
  type: AudienceType
  isActive: boolean
  commonMemberCount: number
  currentMemberCount: number
  otherMemberCount: number
  overlapPercent: number
  kind: AudienceOverlapKind
}

export interface AudienceRelationsSummary {
  series: AudienceSeriesUsageSummary[]
  overlaps: AudienceOverlapSummary[]
}

export interface AudienceStructurePreview {
  educationContext: DerivedAudienceEducationContext
  relations: AudienceRelationsSummary
  planCount: number
  subplanCount: number
  memberCount: number
  isCompatible: boolean
  incompatibilityReason: string | null
}

export interface AudienceStructurePreviewInput {
  audienceId?: number | null
  facultyId: number
  timetableId: number
  educPlanId: number
  educationFormId: number
  educationFormName?: string | null
  educationLevelId: number
  educationLevelName?: string | null
  memberIds?: number[]
  partAudienceIds?: number[]
}

export interface AudienceSummary {
  id: number
  name: string
  shortName: string | null
  code: string | null
  type: AudienceType
  facultyId: number | null
  courseNo: number | null
  educationFormId: number | null
  educationFormName: string | null
  educationLevelId: number | null
  educationLevelName: string | null
  sourceSystem: string | null
  externalId: string | null
  isActive: boolean
  validFrom: string | null
  validTo: string | null
  comment: string | null
  createdAt: string | null
  updatedAt: string | null
  sourceGroupId: number | null
  sourceGroupName: string | null
  baseGroupId: number | null
  memberCount: number | null
  expectedCount: number | null
  plannedMemberCount: number | null
  childGroupCount?: number
  actualMemberCount: number | null
  effectiveMemberCount: number | null
  manualMemberCount?: number | null
  scopeType: AudienceScopeType | null
  timetableId: number | null
  educPlanId: number | null
  subPlanId: number | null
  subPlanIds: number[]
  subjectId: number | null
  numTerm: number | null
  yearEnter: number | null
  parentAudienceId: number | null
  parentAudienceName?: string | null
  groups: AudienceGroupBinding[]
  sources: AudienceSourceSummary[]
  note: string | null
  isSystem: boolean
  seriesCompatible?: boolean
  seriesCompatibilityReason?: string | null
}

export interface AudienceRegistryItem extends AudienceSummary {
  groupCount: number
  planCount: number
  subPlanCount: number
  usageCount: number
}

export interface AudienceRegistryPage {
  items: AudienceRegistryItem[]
  totalCount: number
  limit: number
  offset: number
}

export interface AudienceDetail extends AudienceSummary {
  members: AudienceMemberSummary[]
  parts: AudiencePartSummary[]
  educationContext?: DerivedAudienceEducationContext | null
}

export interface AudienceOption extends AudienceSummary {
  isSyntheticGroupCandidate: boolean
}

export interface AudiencePlanSuggestion {
  groupId: number
  groupName: string
  facultyId: number
  memberCount: number | null
  planId: number | null
  planName: string | null
  subPlanId: number | null
  subPlanName: string | null
  yearEnter: number | null
  numTerm: number | null
}

export interface AudienceGroupSeed {
  groupId: number
  groupName: string
  studentCount?: number | null
}

export interface CreateAudienceFromGroupInput {
  facultyId: number
  groupId: number
  groupName: string
  studentCount?: number | null
}

export interface CreateAudienceFromGroupsInput {
  facultyId: number
  name?: string | null
  note?: string | null
  groups: AudienceGroupSeed[]
}

export interface CreateAudienceFromSourceGroupsInput {
  facultyId: number
  name?: string | null
  note?: string | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  timetableId?: number | null
  scopeType?: AudienceScopeType | null
  groups: AudienceGroupSeed[]
  memberIds?: number[]
}

export interface CreateAudienceManualInput {
  facultyId: number
  name: string
  note?: string | null
  expectedCount?: number | null
  type?: 'stream' | 'virtual'
}

export interface SourceGroupSummary {
  groupId: number
  groupName: string
  facultyId: number
  yearEnter: number | null
  planId: number | null
  planName: string | null
  subPlanId: number | null
  subPlanName: string | null
  subPlanNum?: number | null
  studentCount: number | null
  specialityName?: string | null
  specialityCount?: number | null
  specializationName?: string | null
  specializationCount?: number | null
  sourceLabel?: string | null
}

export interface SourceStudentSummary {
  studentId: number
  entrantId: number
  label: string
  studiesNum: string | null
  fullName: string | null
  groupId: number
  groupName: string
  personalSubPlanId?: number | null
  personalPlanId?: number | null
  personalSubPlanNum?: number | null
  personalSubPlanName?: string | null
  memberSource?: 'group' | 'individual' | 'group_and_individual'
}

export interface AudienceSplitBucketInput {
  name: string
  kind: AudienceSplitKind
  memberIds: number[]
}

export interface CreateAudienceFromStudentSplitInput {
  facultyId: number
  name?: string | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  timetableId?: number | null
  subjectName?: string | null
  scopeType?: AudienceScopeType | null
  buckets: AudienceSplitBucketInput[]
}

export interface CreateSmallAudienceFromStudentsInput {
  facultyId: number
  name: string
  kind?: 'small_group' | 'elective_group'
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  timetableId?: number | null
  subjectName?: string | null
  scopeType?: AudienceScopeType | null
  memberIds: number[]
}

export interface AudienceUpsertInput {
  id?: number | null
  allowEmpty?: boolean
  name: string
  shortName?: string | null
  code?: string | null
  type: AudienceType
  facultyId?: number | null
  courseNo?: number | null
  educationFormId?: number | null
  educationLevelId?: number | null
  educationFormName?: string | null
  educationLevelName?: string | null
  lockEducationToPlan?: boolean
  sourceSystem?: string | null
  externalId?: string | null
  isActive?: boolean
  validFrom?: string | null
  validTo?: string | null
  comment?: string | null
  note?: string | null
  sourceGroupId?: number | null
  sourceGroupIds?: number[]
  sourceGroupName?: string | null
  baseGroupId?: number | null
  expectedCount?: number | null
  scopeType?: AudienceScopeType | null
  timetableId?: number | null
  educPlanId?: number | null
  subPlanId?: number | null
  subPlanIds?: number[]
  subjectId?: number | null
  numTerm?: number | null
  yearEnter?: number | null
  parentAudienceId?: number | null
  memberIds?: number[]
  sourceGroupMemberIds?: number[]
  individualMemberIds?: number[]
  partAudienceIds?: number[]
}

export type AudienceSaveResult =
  | {
      ok: true
      audience: AudienceDetail
    }
  | {
      ok: false
      code: 'AUDIENCE_DUPLICATE'
      message: string
      existingAudienceId: number
      existingMemberCount: number
    }
  | {
      ok: false
      code: 'AUDIENCE_VALIDATION'
      message: string
    }
