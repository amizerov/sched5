export interface LoadCoverageItem {
  plannedStudentHours: number | null
  coveredStudentHours: number | null
}

export interface LoadCoverageSummary {
  plannedStudentHours: number
  coveredStudentHours: number
  coveragePercent: number | null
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
