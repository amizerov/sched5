export type ComparablePlanLoad = {
  nfirm: number
  subPlanId: number
  compTermId: number
  subjectId: number
  classTypeId: number
  yearEnter: number
  numTerm: number
  hoursPerWeek: number
  weeksCount: number
  audienceId?: number | null
}

function identity(load: Pick<ComparablePlanLoad, 'nfirm' | 'compTermId' | 'classTypeId'>): string {
  return `${Number(load.nfirm)}:${Number(load.compTermId)}:${Number(load.classTypeId)}`
}

function nullableId(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function sameNumber(left: unknown, right: unknown): boolean {
  const leftNumber = Number(left)
  const rightNumber = Number(right)
  return Number.isFinite(leftNumber) && Number.isFinite(rightNumber)
    && Math.abs(leftNumber - rightNumber) < 0.0001
}

/**
 * Existing unchanged links are deliberately excluded: an old unresolved link must
 * not prevent an unrelated edit of its series. New or materially changed links
 * are revalidated against NewStud before the link set is replaced.
 */
export function selectPlanLoadsRequiringValidation<T extends ComparablePlanLoad>(
  incoming: T[],
  existing: ComparablePlanLoad[]
): T[] {
  const existingByIdentity = new Map(existing.map((load) => [identity(load), load]))

  return incoming.filter((load) => {
    const stored = existingByIdentity.get(identity(load))
    if (!stored) return true

    return Number(stored.subPlanId) !== Number(load.subPlanId)
      || Number(stored.subjectId) !== Number(load.subjectId)
      || Number(stored.yearEnter) !== Number(load.yearEnter)
      || Number(stored.numTerm) !== Number(load.numTerm)
      || !sameNumber(stored.hoursPerWeek, load.hoursPerWeek)
      || Number(stored.weeksCount) !== Number(load.weeksCount)
      || nullableId(stored.audienceId) !== nullableId(load.audienceId)
  })
}
