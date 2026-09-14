import type { AudienceType } from './audienceTypes'

export function isPlannedManualGroup(input: {
  type: AudienceType
  educPlanId?: number | null
  baseGroupId?: number | null
  sourceGroupIds?: number[] | null
}): boolean {
  const educPlanId = Number(input.educPlanId)
  const baseGroupId = Number(input.baseGroupId)
  const sourceGroupIds = (input.sourceGroupIds ?? []).filter((value) => {
    const groupId = Number(value)
    return Number.isFinite(groupId) && groupId > 0
  })

  return input.type === 'group'
    && Number.isFinite(educPlanId)
    && educPlanId > 0
    && (!Number.isFinite(baseGroupId) || baseGroupId <= 0)
    && sourceGroupIds.length === 0
}
