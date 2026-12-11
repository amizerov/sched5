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
  childExpectedCount?: number
}): AudienceCountResult {
  const expectedCount = nonNegativeInteger(input.expectedCount)
  const uniqueGroups = new Map<number, AudienceCountChild>()
  for (const child of input.children ?? []) {
    if (child.type !== 'group' || !Number.isFinite(child.id) || child.id <= 0) continue
    uniqueGroups.set(child.id, child)
  }

  const childExpectedCount = input.childExpectedCount ?? Array.from(uniqueGroups.values()).reduce(
    (sum, child) => sum + (nonNegativeInteger(child.expectedCount) ?? 0),
    0
  )
  const plannedCount = input.type === 'stream'
    ? nonNegativeInteger(childExpectedCount) ?? expectedCount
    : expectedCount
  const actualCount = nonNegativeInteger(input.actualMemberCount)

  return {
    plannedCount,
    effectiveCount: plannedCount ?? actualCount
  }
}

export function formatAudienceComposition(counts: {
  groupCount: number
  individualCount: number
  plannedCount: number | null
  actualCount: number | null
}): string {
  const { groupCount, individualCount, plannedCount, actualCount } = counts
  const groups = `${groupCount} ${plural(groupCount, 'группа', 'группы', 'групп')}`
  const individuals = `${individualCount} ${plural(individualCount, 'индивидуальный', 'индивидуальных', 'индивидуальных')}`
  const planned = plannedCount == null ? 'не задана' : `${plannedCount} ${plural(plannedCount, 'студент', 'студента', 'студентов')}`
  const actual = actualCount ? `${actualCount} ${plural(actualCount, 'студент', 'студента', 'студентов')}` : 'не уточнена'
  return `${groups} · ${individuals} · Плановая: ${planned} · Фактическая: ${actual}`
}

function plural(value: number, one: string, few: string, many: string): string {
  const mod10 = value % 10
  const mod100 = value % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}
