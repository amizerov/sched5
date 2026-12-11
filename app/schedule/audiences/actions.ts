'use server'

import {
  createAudienceFromGroup,
  createAudienceFromGroups,
  createAudienceFromSourceGroups,
  createAudienceFromStudentSplit,
  createAudienceManual,
  createSmallAudienceFromStudents,
  deleteAudience,
  ensureGroupAudience,
  getAvailableGroupsForAudience,
  getAudienceById,
  getAudienceRelations,
  getIndividualStudentsForAudience,
  getSeriesAudiences,
  getSourceGroupStudents,
  getSourceGroupsStudents,
  searchStudentsForSeriesContext,
  listCompatibleAudiencesForSeries,
  listAudiences,
  previewAudienceStructure,
  previewStreamComposition,
  saveAudienceResult,
  searchEligibleStudentsForAudienceSource,
  searchAudienceOptions,
  searchSourceGroupsForSeries,
  suggestAudiencesFromPlan,
  searchSourceGroups
} from '@/lib/audiences'
import type {
  AudienceDetail,
  AudienceOption,
  AudiencePlanSuggestion,
  AudienceRelationsSummary,
  AudienceSummary,
  AudienceStructurePreview,
  AudienceStructurePreviewInput,
  AudienceSaveResult,
  AudienceUpsertInput,
  CreateAudienceFromGroupInput,
  CreateAudienceFromGroupsInput,
  CreateAudienceFromSourceGroupsInput,
  CreateAudienceFromStudentSplitInput,
  CreateAudienceManualInput,
  CreateSmallAudienceFromStudentsInput,
  SourceGroupSummary,
  SourceStudentSummary
} from '@/lib/audienceTypes'

export async function listAudienceSummariesAction(args?: {
  facultyId?: number | null
  type?: 'all' | 'group' | 'subgroup' | 'stream' | 'virtual' | null
  query?: string | null
}): Promise<AudienceSummary[]> {
  return listAudiences(args)
}

export async function getAudienceDetailAction(audienceId: number): Promise<AudienceDetail | null> {
  return getAudienceById(audienceId)
}

export async function getAudienceRelationsAction(audienceId: number, timetableId: number): Promise<AudienceRelationsSummary> {
  return getAudienceRelations(audienceId, timetableId)
}

export async function saveAudienceAction(input: AudienceUpsertInput): Promise<AudienceSaveResult> {
  return saveAudienceResult(input)
}

export async function previewAudienceStructureAction(
  input: AudienceStructurePreviewInput
): Promise<AudienceStructurePreview> {
  return previewAudienceStructure(input)
}

export async function previewStreamCompositionAction(partIds: number[], memberIds: number[], audienceId: number | null) {
  return previewStreamComposition(partIds, memberIds, audienceId)
}

export async function deleteAudienceAction(audienceId: number): Promise<void> {
  return deleteAudience(audienceId)
}

export async function searchAudienceOptionsAction(args: {
  facultyId: number
  query?: string | null
  type?: 'all' | 'group' | 'subgroup' | 'stream' | 'virtual' | null
  subjectId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<AudienceOption[]> {
  return searchAudienceOptions(args)
}

export async function listAudiencesAction(args?: {
  facultyId?: number | null
  type?: 'all' | 'group' | 'subgroup' | 'stream' | 'virtual' | null
  query?: string | null
}): Promise<AudienceSummary[]> {
  return listAudiences(args)
}

export async function listCompatibleAudiencesForSeriesAction(args: {
  facultyId: number
  timetableId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
  subjectId?: number | null
  educationLevelId?: number | null
  educationLevelName?: string | null
  educationFormId?: number | null
  educationFormName?: string | null
  selectedAudienceId?: number | null
  includeAllFaculty?: boolean | null
  allowedSubPlanIds?: number[]
  allowAnySubPlanInPlan?: boolean | null
}): Promise<AudienceSummary[]> {
  return listCompatibleAudiencesForSeries(args)
}

export async function suggestAudiencesFromPlanAction(args: {
  facultyId: number
  subjectId?: number | null
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<AudiencePlanSuggestion[]> {
  return suggestAudiencesFromPlan(args)
}

export async function createAudienceFromGroupAction(input: CreateAudienceFromGroupInput): Promise<AudienceSummary> {
  return createAudienceFromGroup(input)
}

export async function createAudienceFromGroupsAction(input: CreateAudienceFromGroupsInput): Promise<AudienceSummary> {
  return createAudienceFromGroups(input)
}

export async function createAudienceFromSourceGroupsAction(input: CreateAudienceFromSourceGroupsInput): Promise<AudienceSummary> {
  return createAudienceFromSourceGroups(input)
}

export async function createAudienceFromStudentSplitAction(input: CreateAudienceFromStudentSplitInput): Promise<{
  parent: AudienceSummary
  children: AudienceSummary[]
}> {
  return createAudienceFromStudentSplit(input)
}

export async function createSmallAudienceFromStudentsAction(input: CreateSmallAudienceFromStudentsInput): Promise<AudienceSummary> {
  return createSmallAudienceFromStudents(input)
}

export async function createAudienceManualAction(input: CreateAudienceManualInput): Promise<AudienceSummary> {
  return createAudienceManual(input)
}

export async function ensureGroupAudienceAction(args: {
  facultyId: number
  groupId: number
  groupName: string
  studentCount?: number | null
}): Promise<AudienceSummary> {
  return ensureGroupAudience(args)
}

export async function searchAudienceSourceGroupsAction(args: {
  facultyId: number
  query?: string | null
  limit?: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
}): Promise<SourceGroupSummary[]> {
  return searchSourceGroups(args)
}

export async function searchSeriesSourceGroupsAction(args: {
  facultyId: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<SourceGroupSummary[]> {
  return searchSourceGroupsForSeries(args)
}

export async function getAvailableGroupsForAudienceAction(args: {
  facultyId: number
  planId: number
  subPlanId: number
  yearEnter: number
}): Promise<SourceGroupSummary[]> {
  return getAvailableGroupsForAudience(args)
}

export async function searchSeriesStudentsAction(args: {
  facultyId: number
  planId?: number | null
  subPlanId?: number | null
  yearEnter?: number | null
  numTerm?: number | null
}): Promise<SourceStudentSummary[]> {
  return searchStudentsForSeriesContext(args)
}

export async function getIndividualStudentsForAudienceAction(args: {
  facultyId: number
  planId: number
  yearEnter?: number | null
}): Promise<SourceStudentSummary[]> {
  return getIndividualStudentsForAudience(args)
}

export async function getAudienceSourceGroupStudentsAction(args: {
  facultyId: number
  groupId: number
}): Promise<SourceStudentSummary[]> {
  return getSourceGroupStudents(args)
}

export async function getAudienceSourceGroupsStudentsAction(args: {
  facultyId: number
  groupIds: number[]
}): Promise<SourceStudentSummary[]> {
  return getSourceGroupsStudents(args)
}

export async function searchEligibleStudentsForAudienceSourceAction(args: {
  facultyId: number
  query?: string | null
  groupId?: number | null
  limit?: number | null
}): Promise<SourceStudentSummary[]> {
  return searchEligibleStudentsForAudienceSource(args)
}

export async function getSeriesAudiencesAction(seriesId: number): Promise<AudienceSummary[]> {
  return getSeriesAudiences(seriesId)
}
