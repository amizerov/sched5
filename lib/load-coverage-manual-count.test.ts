import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { calculateStudentHourCoverage, classifyPlanLoadCoverage } from './loadCoverage.ts'

test('ручная численность пустой учебной группы участвует в покрытии нагрузки', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: Array.from({ length: 202 }, (_, index) => index + 1),
    series: [
      { actualHours: 36, manualStudentCount: 29 }
    ]
  })

  assert.equal(coverage.coveredStudentHours, 36 * 29)
  assert.equal(coverage.fulfilledStudentHours, 36 * 29)
  assert.equal(coverage.coveragePercent, 14)
  assert.equal(classifyPlanLoadCoverage({
    isSchedulable: true,
    targetStudentCount: 202,
    coveredStudentHours: coverage.coveredStudentHours,
    fulfilledStudentHours: coverage.fulfilledStudentHours,
    plannedStudentHours: coverage.plannedStudentHours
  }), 'partial')
})

test('ручная численность не закрывает всю нагрузку при нулевом контингенте плана', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 72,
    targetStudentIds: [],
    series: [
      { actualHours: 72, manualStudentCount: 23 }
    ]
  })

  assert.equal(classifyPlanLoadCoverage({
    isSchedulable: true,
    targetStudentCount: 0,
    coveredStudentHours: coverage.coveredStudentHours,
    fulfilledStudentHours: coverage.fulfilledStudentHours,
    plannedStudentHours: coverage.plannedStudentHours
  }), 'partial')
})
