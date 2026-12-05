import type { PlanFlowCoverageStatus } from './plan-flow-types'

export function getPlanLoadAvailability(input: {
  isSchedulable: boolean
  resolutionReason: string | null
  coverageStatus: PlanFlowCoverageStatus
  audienceIsAmbiguous: boolean
  selectedAudienceMemberCount: number | null
}): {
  canCreateSeriesNow: boolean
  needsAudienceSelection: boolean
  notSchedulableReason: string | null
} {
  // Полное покрытие — предупреждение, а не запрет: дополнительные серии
  // могут быть нужны при планировании на ещё не сформированный контингент.
  const canCreateSeriesNow = input.isSchedulable
  const needsAudienceSelection = input.isSchedulable && (
    input.audienceIsAmbiguous
    || input.selectedAudienceMemberCount == null
    || input.selectedAudienceMemberCount <= 0
  )
  const notSchedulableReason = input.isSchedulable ? null : input.resolutionReason

  return { canCreateSeriesNow, needsAudienceSelection, notSchedulableReason }
}
