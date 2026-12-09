import type {
  EducPlanCoverageExplanation,
  PlanFlowCoverageExplanation,
  PlanFlowsPageData
} from './plan-flow-types'

export function buildEducPlanCoverageExplanation(
  data: PlanFlowsPageData,
  subPlanId: number | null = null
): EducPlanCoverageExplanation {
  const selectedLoads = data.loads
    .filter((load) => subPlanId == null || load.subPlanId === subPlanId)
    .filter((load) => load.isSchedulable && load.coverageExplanation != null)
  const loads = selectedLoads
    .map((load) => load.coverageExplanation)
    .filter((item): item is PlanFlowCoverageExplanation => item != null)
  const determinateLoads = loads.filter((load) => load.completeness === 'complete')
  const requiredGroupHours = determinateLoads.reduce((sum, load) => sum + load.requiredGroupHours, 0)
  const actualGroupHours = determinateLoads.every((load) => load.actualGroupHours != null)
    ? determinateLoads.reduce((sum, load) => sum + (load.actualGroupHours ?? 0), 0)
    : null
  const coveredGroupHours = determinateLoads.every((load) => load.coveredGroupHours != null)
    ? determinateLoads.reduce((sum, load) => sum + (load.coveredGroupHours ?? 0), 0)
    : null
  const missingGroupHours = coveredGroupHours == null
    ? null
    : Math.max(0, requiredGroupHours - coveredGroupHours)
  const excessGroupHours = determinateLoads.reduce((sum, load) => sum + (load.excessGroupHours ?? 0), 0)
  const indeterminateLoadCount = loads.filter((load) => load.completeness !== 'complete').length
  const recommendations: string[] = []
  if (indeterminateLoadCount > 0) {
    recommendations.push(`Для ${indeterminateLoadCount} ${indeterminateLoadCount === 1 ? 'нагрузки' : 'нагрузок'} состав целевых групп требует уточнения.`)
  }
  if (loads.some((load) => load.uncoveredGroupCount > 0)) {
    recommendations.push('В части нагрузок отсутствуют занятия для отдельных целевых групп.')
  }
  if (loads.some((load) => load.partiallyCoveredGroupCount > 0)) {
    recommendations.push('В части нагрузок размещено меньше нормативного количества часов.')
  }
  if (excessGroupHours > 0) {
    recommendations.push(`Фактическая нагрузка превышает норматив на ${excessGroupHours} группо-ч.`)
  }

  return {
    educPlanId: data.educPlanId,
    educPlanName: data.educPlanName,
    subPlanId,
    coveragePercent: requiredGroupHours > 0 && coveredGroupHours != null
      ? Math.round((coveredGroupHours / requiredGroupHours) * 10000) / 100
      : null,
    requiredGroupHours,
    actualGroupHours,
    coveredGroupHours,
    missingGroupHours,
    excessGroupHours,
    loadCount: loads.length,
    fullyCoveredLoadCount: loads.filter((load) => load.coveragePercent === 100).length,
    partiallyCoveredLoadCount: loads.filter((load) => load.coveragePercent != null && load.coveragePercent > 0 && load.coveragePercent < 100).length,
    uncoveredLoadCount: loads.filter((load) => load.coveragePercent === 0).length,
    indeterminateLoadCount,
    recommendations,
    loads
  }
}
