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
  fallbackStudentCount?: number
}

export interface StudentHourCoverage extends LoadCoverageItem {
  coveragePercent: number | null
}

export function calculateStudentHourCoverage(input: {
  requiredHours: number
  targetStudentCount: number
  series: Iterable<SeriesCoverageContribution>
}): StudentHourCoverage {
  const requiredHours = Number.isFinite(input.requiredHours) ? Math.max(0, input.requiredHours) : 0
  const targetStudentCount = Number.isFinite(input.targetStudentCount)
    ? Math.max(0, Math.trunc(input.targetStudentCount))
    : 0
  const plannedStudentHours = requiredHours > 0 && targetStudentCount > 0
    ? requiredHours * targetStudentCount
    : null
  const hoursByStudentId = new Map<number, number>()
  let fallbackCoveredStudentHours = 0

  for (const contribution of input.series) {
    const actualHours = Number.isFinite(contribution.actualHours)
      ? Math.min(requiredHours, Math.max(0, contribution.actualHours))
      : 0
    if (actualHours <= 0) continue

    const studentIds = Array.from(contribution.studentIds ?? [])
    if (studentIds.length > 0) {
      for (const studentId of studentIds) {
        if (!Number.isFinite(studentId) || studentId <= 0) continue
        hoursByStudentId.set(
          studentId,
          Math.min(requiredHours, (hoursByStudentId.get(studentId) ?? 0) + actualHours)
        )
      }
      continue
    }

    const fallbackStudentCount = Number(contribution.fallbackStudentCount)
    if (Number.isFinite(fallbackStudentCount) && fallbackStudentCount > 0) {
      fallbackCoveredStudentHours += actualHours * fallbackStudentCount
    }
  }

  const uniqueCoveredStudentHours = Array.from(hoursByStudentId.values())
    .reduce((sum, studentHours) => sum + Math.min(requiredHours, studentHours), 0)
  const coveredStudentHours = plannedStudentHours == null
    ? null
    : Math.min(plannedStudentHours, uniqueCoveredStudentHours + fallbackCoveredStudentHours)
  const coveragePercent = plannedStudentHours != null && coveredStudentHours != null
    ? Math.min(100, Math.max(0, Math.round((coveredStudentHours / plannedStudentHours) * 100)))
    : null

  return { plannedStudentHours, coveredStudentHours, coveragePercent }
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
    ? Math.min(100, Math.max(0, Math.round((coveredStudentHours / plannedStudentHours) * 100)))
    : null

  return { plannedStudentHours, coveredStudentHours, coveragePercent }
}
