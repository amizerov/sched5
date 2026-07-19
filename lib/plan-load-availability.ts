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
  const canCreateSeriesNow = input.isSchedulable && input.coverageStatus !== 'covered'
  const needsAudienceSelection = input.isSchedulable && (
    input.audienceIsAmbiguous
    || input.selectedAudienceMemberCount == null
    || input.selectedAudienceMemberCount <= 0
  )
  const notSchedulableReason = !input.isSchedulable
    ? input.resolutionReason
    : input.coverageStatus === 'covered'
      ? 'Нагрузка уже покрыта'
      : null

  return { canCreateSeriesNow, needsAudienceSelection, notSchedulableReason }
}
