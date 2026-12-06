import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateGroupLoadCoverage } from './group-load-coverage'

test('isolated new timetable cycle calculates coverage from local groups without NewStud', () => {
  const createdGroups = [101, 102]
  const createdSeries = [501, 502]
  const result = calculateGroupLoadCoverage({
    targets: createdGroups.map((groupId) => ({ groupId, requiredHours: 36 })),
    contributions: [
      { lessonId: createdSeries[0], groupId: 101, academicHours: 36 },
      { lessonId: createdSeries[1], groupId: 102, academicHours: 18 }
    ]
  })

  assert.equal(result.plannedHours, 72)
  assert.equal(result.actualHours, 54)
  assert.equal(result.coveredHours, 54)
  assert.equal(result.completionPercent, 75)
  assert.equal(result.groups.find((group) => group.groupId === 101)?.status, 'covered')
  assert.equal(result.groups.find((group) => group.groupId === 102)?.status, 'partial')
})

test('changing student count does not change group coverage', () => {
  const calculate = (expectedCount: number) => calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, expectedCount }],
    contributions: [{ lessonId: 501, groupId: 101, academicHours: 18 }]
  })

  const before = calculate(25)
  const after = calculate(40)

  assert.equal(before.completionPercent, 50)
  assert.equal(after.completionPercent, before.completionPercent)
  assert.equal(after.actualCoveragePercent, before.actualCoveragePercent)
})
