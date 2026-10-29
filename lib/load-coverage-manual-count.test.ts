import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { calculateStudentHourCoverage } from './loadCoverage.ts'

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
})
