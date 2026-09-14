export function isUnplacedSeriesDraft(input: {
  lessonCount: number
  templateSlotCount: number
}): boolean {
  return input.lessonCount === 0 && input.templateSlotCount === 0
}

export function hasAssignedPlanLoadComposition(
  planLoads: Array<{ audienceId?: number | null; sourceAudienceIds?: number[] }> | undefined
): boolean {
  return planLoads?.some((load) => (
    load.audienceId != null || (load.sourceAudienceIds?.length ?? 0) > 0
  )) ?? false
}

export function requiresCompositionForNewSeriesPlacement(input: {
  hasActivePlanFlow: boolean
  isEditMode: boolean
  hasComposition: boolean
  lessonCount: number
  templateSlotCount: number
}): boolean {
  return input.hasActivePlanFlow
    && !input.isEditMode
    && !input.hasComposition
    && !isUnplacedSeriesDraft({
      lessonCount: input.lessonCount,
      templateSlotCount: input.templateSlotCount
    })
}
