import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateGroupLoadCoverage } from './group-load-coverage.ts'

test('excess in one group does not cover a missing group', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36 }, { groupId: 102, requiredHours: 36 }],
    contributions: [{ lessonId: 1, groupId: 101, academicHours: 72 }]
  })
  assert.equal(result.coveragePercent, 50)
  assert.equal(result.plannedHours, 72)
  assert.equal(result.actualHours, 72)
  assert.equal(result.coveredHours, 36)
  assert.equal(result.excessHours, 36)
  assert.equal(result.missingHours, 36)
  assert.equal(result.actualCoveragePercent, 100)
  assert.equal(result.completionPercent, 50)
  assert.equal(result.groups[0].status, 'covered')
  assert.equal(result.groups[1].status, 'uncovered')
})

test('common group lessons cover every complete subgroup', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [{ lessonId: 1, groupId: 101, academicHours: 36 }]
  })
  assert.equal(result.coveragePercent, 100)
  assert.equal(result.actualCoveragePercent, 100)
  assert.equal(result.completionPercent, 100)
  assert.equal(result.groups[0].partCoverage[0].fulfilledHours, 36)
  assert.equal(result.groups[0].partCoverage[1].fulfilledHours, 36)
})

test('subgroup shortage determines guaranteed parent coverage', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [
      { lessonId: 1, groupId: 101, subgroupId: 201, academicHours: 36 },
      { lessonId: 2, groupId: 101, subgroupId: 202, academicHours: 18 }
    ]
  })
  assert.equal(result.coveragePercent, 50)
  assert.equal(result.groups[0].status, 'partial')
})

test('incomplete subgroup decomposition is indeterminate', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201], subgroupsComplete: false }],
    contributions: []
  })
  assert.equal(result.status, 'indeterminate')
  assert.equal(result.coveragePercent, null)
})

test('duplicate paths to one lesson do not double count its hours', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36 }],
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 36 },
      { lessonId: 1, groupId: 101, academicHours: 36 }
    ]
  })
  assert.equal(result.groups[0].actualHours, 36)
  assert.equal(result.groups[0].coveredHours, 36)
  assert.equal(result.groups[0].excessHours, 0)
  assert.equal(result.coveragePercent, 100)
})

test('missing target groups produce an indeterminate result', () => {
  const result = calculateGroupLoadCoverage({ targets: [], contributions: [] })
  assert.equal(result.status, 'indeterminate')
  assert.equal(result.coveragePercent, null)
})
