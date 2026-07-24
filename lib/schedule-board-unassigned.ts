import type { PlanFlowLoadCandidate } from './plan-flow-types'

export type ScheduleBoardUnassignedStatus = 'unassigned' | 'partial' | 'blocked'

export type ScheduleBoardUnassignedItem = {
  key: string
  subjectName: string
  lessonType: string
  subPlanName: string
  audienceName: string | null
  teacherName: string | null
  studentCount: number
  totalHours: number
  remainingHours: number
  coveragePercent: number
  status: ScheduleBoardUnassignedStatus
  reason: string | null
  canCreateSeriesNow: boolean
}

function normalizedHours(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.round(value * 100) / 100) : 0
}

function itemStatus(load: PlanFlowLoadCandidate): ScheduleBoardUnassignedStatus {
  if (!load.isSchedulable || !load.canCreateSeriesNow) return 'blocked'
  return load.coverageStatus === 'partial' ? 'partial' : 'unassigned'
}

function itemReason(load: PlanFlowLoadCandidate): string | null {
  if (load.notSchedulableReason) return load.notSchedulableReason
  if (load.resolutionReason) return load.resolutionReason
  if (!load.audienceId) return 'Не выбран состав слушателей'
  if (!load.prepodId) return 'Не выбран преподаватель'
  return null
}

/**
 * Builds the dispatcher pool from plan loads that are not completely covered by
 * factual Schedule rows. The function is deliberately pure so the same
 * classification can be tested without a database.
 */
export function buildScheduleBoardUnassignedItems(
  loads: PlanFlowLoadCandidate[]
): ScheduleBoardUnassignedItem[] {
  return loads
    .filter((load) => load.coverageStatus !== 'covered' && load.totalHours > 0)
    .map((load) => ({
      key: `${load.nfirm}:${load.educPlanId}:${load.subPlanId}:${load.compTermId}:${load.classTypeId}`,
      subjectName: load.subjectName,
      lessonType: load.classTypeName,
      subPlanName: load.subPlanName,
      audienceName: load.audienceName,
      teacherName: load.prepodName,
      studentCount: Math.max(0, Math.trunc(load.studentCount)),
      totalHours: normalizedHours(load.totalHours),
      remainingHours: normalizedHours(load.remainingHours),
      coveragePercent: Math.max(0, Math.min(100, Math.round(load.coveragePercent ?? 0))),
      status: itemStatus(load),
      reason: itemReason(load),
      canCreateSeriesNow: load.canCreateSeriesNow
    }))
    .sort((left, right) => {
      const statusOrder = { unassigned: 0, partial: 1, blocked: 2 }
      return statusOrder[left.status] - statusOrder[right.status]
        || left.subjectName.localeCompare(right.subjectName, 'ru', { numeric: true })
        || left.lessonType.localeCompare(right.lessonType, 'ru', { numeric: true })
        || left.subPlanName.localeCompare(right.subPlanName, 'ru', { numeric: true })
    })
}
