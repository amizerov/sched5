export type PlanLoadEditorAssignment = {
  audienceId: number | null
  sourceAudienceIds: number[]
}

export type PlanLoadEditorCandidate = {
  nfirm: number
  subPlanId: number
  compTermId: number
  classTypeId: number
  audienceId: number | null
  coverageStatus?: string
  linkedSeriesIds?: number[]
  seriesAudienceAssignments?: Array<{
    seriesId: number
    audienceId: number | null
  }>
}

export function planLoadAssignmentKey(load: Pick<PlanLoadEditorCandidate, 'nfirm' | 'subPlanId' | 'compTermId' | 'classTypeId'>): string {
  return [load.nfirm, load.subPlanId, load.compTermId, load.classTypeId].map(Number).join(':')
}

export function initialPlanLoadAssignment(
  load: PlanLoadEditorCandidate,
  currentSeriesId: number | null
): PlanLoadEditorAssignment {
  const currentSeriesAssignment = currentSeriesId == null
    ? undefined
    : load.seriesAudienceAssignments?.find((item) => item.seriesId === currentSeriesId)

  return {
    audienceId: currentSeriesId == null
      ? load.audienceId
      : currentSeriesAssignment?.audienceId ?? null,
    sourceAudienceIds: []
  }
}

export function shouldIncludePlanLoadInEditor(
  load: PlanLoadEditorCandidate,
  currentSeriesId: number | null
): boolean {
  if (load.coverageStatus === 'covered') {
    return currentSeriesId != null && Boolean(load.linkedSeriesIds?.includes(currentSeriesId))
  }

  if (currentSeriesId != null) {
    return Boolean(load.linkedSeriesIds?.includes(currentSeriesId))
  }

  // A completely uncovered load already owned by another series is repaired in
  // that series. A partially covered load may legitimately be split further.
  return load.coverageStatus !== 'uncovered' || (load.linkedSeriesIds?.length ?? 0) === 0
}
