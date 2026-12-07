import type { AudienceType } from './audienceTypes'

export interface AudienceCountChild {
  id: number
  type: AudienceType
  expectedCount: number | null
}

export interface AudienceCountResult {
  plannedCount: number | null
  effectiveCount: number | null
}

function nonNegativeInteger(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(Number(value))) return null
  const normalized = Math.max(0, Math.trunc(Number(value)))
  return normalized > 0 ? normalized : null
}

/**
 * Returns the planning/room-capacity count. Student membership is deliberately
 * not used here: a group may have an expected size without a personal roster.
 */
export function calculateAudienceCount(input: {
  type: AudienceType
  expectedCount?: number | null
  actualMemberCount?: number | null
  children?: AudienceCountChild[]
}): AudienceCountResult {
  const expectedCount = nonNegativeInteger(input.expectedCount)
  const uniqueGroups = new Map<number, AudienceCountChild>()
  for (const child of input.children ?? []) {
    if (child.type !== 'group' || !Number.isFinite(child.id) || child.id <= 0) continue
    uniqueGroups.set(child.id, child)
  }

  const childExpectedCount = Array.from(uniqueGroups.values()).reduce(
    (sum, child) => sum + (nonNegativeInteger(child.expectedCount) ?? 0),
    0
  )
  const plannedCount = input.type === 'stream' && uniqueGroups.size > 0
    ? childExpectedCount > 0 ? childExpectedCount : expectedCount
    : expectedCount
  const actualCount = nonNegativeInteger(input.actualMemberCount)

  return {
    plannedCount,
    effectiveCount: plannedCount ?? actualCount
  }
}
