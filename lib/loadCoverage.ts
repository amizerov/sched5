export interface LoadCoverageItem {
  plannedStudentHours: number | null
  coveredStudentHours: number | null
}

export interface LoadCoverageSummary {
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
}

export interface SeriesCoverageContribution {
  actualHours: number
  studentIds?: Iterable<number>
  manualStudentCount?: number
}

export interface StudentHourCoverage {
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
  fulfilledStudentHours: number
  fulfillmentPercent: number | null
  excessStudentHours: number
}

export type PlanLoadCoverageStatus = 'uncovered' | 'partial' | 'covered' | 'not_applicable'

export function classifyPlanLoadCoverage(input: {
  isSchedulable: boolean
  targetStudentCount: number
  coveredStudentHours: number
  fulfilledStudentHours: number
  plannedStudentHours: number
}): PlanLoadCoverageStatus {
  if (!input.isSchedulable) return 'not_applicable'

  const targetStudentCount = Math.max(0, Math.trunc(Number(input.targetStudentCount) || 0))
  const coveredStudentHours = Math.max(0, Number(input.coveredStudentHours) || 0)
  const fulfilledStudentHours = Math.max(0, Number(input.fulfilledStudentHours) || 0)
  const plannedStudentHours = Math.max(0, Number(input.plannedStudentHours) || 0)

  if (coveredStudentHours <= 0) return 'uncovered'

  // Пока NewStud не распределил студентов, ручная численность уже созданной
  // плановой группы подтверждает лишь частичное покрытие. Она не доказывает,
  // что вся нагрузка закрыта, и не должна блокировать следующие группы.
  if (targetStudentCount <= 0) return 'partial'

  return fulfilledStudentHours >= plannedStudentHours ? 'covered' : 'partial'
}

export function calculateStudentHourCoverage(input: {
  requiredHours: number
  targetStudentIds: Iterable<number>
  series: Iterable<SeriesCoverageContribution>
}): StudentHourCoverage {
  const requiredHours = Number.isFinite(input.requiredHours) ? Math.max(0, input.requiredHours) : 0
  const targetStudentIds = new Set(
    Array.from(input.targetStudentIds ?? [])
      .map(Number)
      .filter((studentId) => Number.isFinite(studentId) && studentId > 0)
      .map(Math.trunc)
  )
  const plannedStudentHours = requiredHours * targetStudentIds.size
  const hoursByStudentId = new Map<number, number>()
  let manualCoveredStudentHours = 0
  let manualFulfilledStudentHours = 0

  for (const contribution of input.series) {
    const actualHours = Number.isFinite(contribution.actualHours)
      ? Math.max(0, contribution.actualHours)
      : 0
    if (actualHours <= 0) continue

    const studentIds = Array.from(contribution.studentIds ?? [])
    for (const rawStudentId of studentIds) {
      const studentId = Math.trunc(Number(rawStudentId))
      if (!targetStudentIds.has(studentId)) continue
      hoursByStudentId.set(
        studentId,
        (hoursByStudentId.get(studentId) ?? 0) + actualHours
      )
    }

    const manualStudentCount = Number.isFinite(Number(contribution.manualStudentCount))
      ? Math.max(0, Math.trunc(Number(contribution.manualStudentCount)))
      : 0
    manualCoveredStudentHours += manualStudentCount * actualHours
    manualFulfilledStudentHours += manualStudentCount * Math.min(requiredHours, actualHours)
  }

  const coveredStudentHours = Array.from(hoursByStudentId.values())
    .reduce((sum, studentHours) => sum + studentHours, manualCoveredStudentHours)
  const fulfilledStudentHours = Array.from(hoursByStudentId.values())
    .reduce((sum, studentHours) => sum + Math.min(requiredHours, studentHours), manualFulfilledStudentHours)
  const coveragePercent = plannedStudentHours > 0
    ? Math.max(0, Math.round((coveredStudentHours / plannedStudentHours) * 100))
    : null
  const fulfillmentPercent = plannedStudentHours > 0
    ? Math.min(100, Math.max(0, Math.round((fulfilledStudentHours / plannedStudentHours) * 100)))
    : null
  const excessStudentHours = Math.max(0, coveredStudentHours - fulfilledStudentHours)

  return {
    plannedStudentHours,
    coveredStudentHours,
    coveragePercent,
    fulfilledStudentHours,
    fulfillmentPercent,
    excessStudentHours
  }
}

export function summarizeLoadCoverage(items: LoadCoverageItem[]): LoadCoverageSummary {
  const plannedStudentHours = items.reduce((sum, item) => {
    const value = Number(item.plannedStudentHours)
    return sum + (Number.isFinite(value) && value > 0 ? value : 0)
  }, 0)
  const coveredStudentHours = items.reduce((sum, item) => {
    const value = Number(item.coveredStudentHours)
    return sum + (Number.isFinite(value) && value > 0 ? value : 0)
  }, 0)
  const coveragePercent = plannedStudentHours > 0
    ? Math.max(0, Math.round((coveredStudentHours / plannedStudentHours) * 100))
    : null

  return { plannedStudentHours, coveredStudentHours, coveragePercent }
}
