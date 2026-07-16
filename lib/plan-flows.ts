import type { PlanFlowCluster, PlanFlowExistingSeries, PlanFlowLoadCandidate } from './plan-flow-types'

export const SMALL_FLOW_STUDENT_THRESHOLD = 10

function numericKey(value: number): string {
  return Number(value).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')
}

export function buildExactFlowCompatibilityKey(load: PlanFlowLoadCandidate): string {
  return [
    load.nfirm,
    load.timetableId,
    load.educPlanId,
    load.yearEnter,
    load.numTerm,
    load.subjectId,
    load.classTypeId,
    numericKey(load.hoursPerWeek),
    load.weeksCount,
    load.replacementKind,
    load.specialTreatmentId ?? 0
  ].join('|')
}

export function buildPlanFlowClusters(
  loads: PlanFlowLoadCandidate[],
  existingSeriesByKey: ReadonlyMap<string, PlanFlowExistingSeries[]> = new Map()
): PlanFlowCluster[] {
  const grouped = new Map<string, PlanFlowLoadCandidate[]>()

  for (const load of loads) {
    if (!load.isSchedulable) continue
    if (!Number.isFinite(load.hoursPerWeek) || load.hoursPerWeek <= 0) continue
    if (!Number.isFinite(load.weeksCount) || load.weeksCount <= 0) continue
    const key = buildExactFlowCompatibilityKey(load)
    const group = grouped.get(key) ?? []
    group.push(load)
    grouped.set(key, group)
  }

  return Array.from(grouped.entries()).map(([key, clusterLoads]) => {
    const first = clusterLoads[0]
    const subPlanIds = new Set(clusterLoads.map((load) => load.subPlanId))
    const audienceIds = new Set(clusterLoads.map((load) => load.audienceId).filter((id): id is number => id != null))
    const studentIds = new Set(clusterLoads.flatMap((load) => load.groupStudentIds))
    const groupKeys = new Set(clusterLoads.flatMap((load) => load.groupKeys))
    const teacherIds = new Set(clusterLoads.map((load) => load.prepodId).filter((id): id is number => id != null))

    return {
      key,
      subjectId: first.subjectId,
      subjectName: first.subjectName,
      classTypeId: first.classTypeId,
      classTypeName: first.classTypeName,
      yearEnter: first.yearEnter,
      numTerm: first.numTerm,
      hoursPerWeek: first.hoursPerWeek,
      weeksCount: first.weeksCount,
      totalHours: first.totalHours,
      compatibilityLevel: 'exact' as const,
      loads: clusterLoads.sort((left, right) => (
        (left.subPlanNum ?? Number.MAX_SAFE_INTEGER) - (right.subPlanNum ?? Number.MAX_SAFE_INTEGER)
        || left.subPlanName.localeCompare(right.subPlanName, 'ru')
      )),
      subPlanCount: subPlanIds.size,
      groupCount: groupKeys.size,
      sourceAudienceCount: audienceIds.size,
      distinctStudentCount: studentIds.size,
      hasTeacherConflict: teacherIds.size > 1,
      hasAudienceMissing: clusterLoads.some((load) => load.audienceId == null),
      hasCoveredLoads: clusterLoads.some((load) => load.coverageStatus === 'partial' || load.coverageStatus === 'covered'),
      existingSeries: existingSeriesByKey.get(key) ?? []
    }
  }).sort((left, right) => (
    Number(right.loads.length > 1) - Number(left.loads.length > 1)
    || Number(left.distinctStudentCount > SMALL_FLOW_STUDENT_THRESHOLD) - Number(right.distinctStudentCount > SMALL_FLOW_STUDENT_THRESHOLD)
    || left.subjectName.localeCompare(right.subjectName, 'ru')
    || left.classTypeId - right.classTypeId
  ))
}
