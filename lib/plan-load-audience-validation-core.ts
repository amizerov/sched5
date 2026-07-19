export function normalizeStudentIds(values: Iterable<number>): Set<number> {
  return new Set(
    Array.from(values ?? [])
      .map(Number)
      .filter((value) => Number.isFinite(value) && value > 0)
      .map(Math.trunc)
  )
}

export function findInvalidAudienceStudentIds(
  targetStudentIds: Iterable<number>,
  audienceStudentIds: Iterable<number>
): number[] {
  const target = normalizeStudentIds(targetStudentIds)
  return Array.from(normalizeStudentIds(audienceStudentIds))
    .filter((studentId) => !target.has(studentId))
    .sort((left, right) => left - right)
}

export function studentBelongsToSubPlan(input: {
  targetSubPlanId: number
  targetSubPlanNumber: number
  physicalSubPlanId: number | null
  entrantSubPlanIds: Iterable<number>
}): boolean {
  if (Number(input.targetSubPlanNumber) === 0) return true
  if (Number(input.physicalSubPlanId) === Number(input.targetSubPlanId)) return true
  return Array.from(input.entrantSubPlanIds ?? []).some(
    (subPlanId) => Number(subPlanId) === Number(input.targetSubPlanId)
  )
}
