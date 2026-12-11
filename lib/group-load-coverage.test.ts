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

test('subgroup coverage uses the arithmetic mean after capping each part', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [
      { lessonId: 1, groupId: 101, subgroupId: 201, academicHours: 36 },
      { lessonId: 2, groupId: 101, subgroupId: 202, academicHours: 18 }
    ]
  })
  assert.equal(result.coveragePercent, 75)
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
  assert.equal(result.completeness, 'incomplete')
  assert.equal(result.diagnostics[0].code, 'target-groups-not-defined')
})

test('a group without students is covered by real Schedule hours', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72, expectedCount: 0 }],
    contributions: [{ lessonId: 1, groupId: 101, academicHours: 72 }]
  })
  assert.equal(result.completionPercent, 100)
  assert.equal(result.completeness, 'complete')
})

test('student count does not affect coverage', () => {
  const withTwenty = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72, expectedCount: 20 }],
    contributions: [{ lessonId: 1, groupId: 101, academicHours: 36 }]
  })
  const withForty = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72, expectedCount: 40 }],
    contributions: [{ lessonId: 1, groupId: 101, academicHours: 36 }]
  })
  assert.equal(withTwenty.completionPercent, withForty.completionPercent)
})

test('three groups aggregate capped group-hours without student weighting', () => {
  const result = calculateGroupLoadCoverage({
    targets: [101, 102, 103].map((groupId) => ({ groupId, requiredHours: 72 })),
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 72 },
      { lessonId: 2, groupId: 102, academicHours: 70 },
      { lessonId: 3, groupId: 103, academicHours: 72 }
    ]
  })
  assert.equal(result.completionPercent, 99.07)
})

test('two groups at 90 and 54 hours produce 87.5 percent completion', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72 }, { groupId: 102, requiredHours: 72 }],
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 90 },
      { lessonId: 2, groupId: 102, academicHours: 54 }
    ]
  })
  assert.equal(result.completionPercent, 87.5)
  assert.equal(result.actualCoveragePercent, 100)
  assert.equal(result.excessHours, 18)
})

test('subgroup coverage is the arithmetic mean after capping each part', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [
      { lessonId: 1, groupId: 101, subgroupId: 201, academicHours: 72 },
      { lessonId: 2, groupId: 101, subgroupId: 202, academicHours: 60 }
    ]
  })
  assert.equal(result.completionPercent, 91.67)
})

test('subgroup excess is capped before arithmetic averaging', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [
      { lessonId: 1, groupId: 101, subgroupId: 201, academicHours: 90 },
      { lessonId: 2, groupId: 101, subgroupId: 202, academicHours: 54 }
    ]
  })
  assert.equal(result.completionPercent, 87.5)
  assert.equal(result.groups[0].excessHours, 9)
})

test('common group and separate subgroup lessons are combined per subgroup', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201, 202], subgroupsComplete: true }],
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 12 },
      { lessonId: 2, groupId: 101, subgroupId: 201, academicHours: 24 },
      { lessonId: 3, groupId: 101, subgroupId: 202, academicHours: 18 }
    ]
  })
  assert.equal(result.completionPercent, 91.67)
})

test('target group without series has zero completion', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72 }],
    contributions: []
  })
  assert.equal(result.completionPercent, 0)
  assert.equal(result.groups[0].status, 'uncovered')
})

test('unresolved target groups are incomplete, not zero coverage', () => {
  const result = calculateGroupLoadCoverage({
    targets: [],
    contributions: [],
    targetResolution: {
      completeness: 'incomplete',
      diagnostics: [{ code: 'target-groups-pending', kind: 'incomplete-schedule', message: 'Группы ещё не сформированы' }]
    }
  })
  assert.equal(result.completionPercent, null)
  assert.equal(result.completeness, 'incomplete')
  assert.equal(result.diagnostics[0].code, 'target-groups-pending')
})

test('known targets remain visible when composition resolution is incomplete', () => {
  const result = calculateGroupLoadCoverage({
    targets: [
      { groupId: 101, requiredHours: 72 },
      { groupId: 101, requiredHours: 72 },
      { groupId: 102, requiredHours: 72 }
    ],
    contributions: [],
    targetResolution: {
      completeness: 'incomplete',
      diagnostics: [{ code: 'audience-relations-not-loaded', kind: 'incomplete-schedule', message: 'Состав не загружен' }]
    }
  })
  assert.deepEqual(result.groups.map((group) => group.groupId), [101, 102])
  assert.equal(result.requiredHours, 144)
  assert.equal(result.groups[0].requiredHours, 72)
  assert.equal(result.groups[0].actualHours, null)
  assert.equal(result.coveragePercent, null)
})

test('structural audience violations are data errors, not incomplete coverage', () => {
  const result = calculateGroupLoadCoverage({
    targets: [],
    contributions: [],
    targetResolution: {
      completeness: 'invalid',
      diagnostics: [{
        code: 'invalid-subgroup-parent',
        kind: 'data-error',
        message: 'Подгруппа ссылается на родителя неправильного типа'
      }]
    }
  })
  assert.equal(result.completeness, 'invalid')
  assert.equal(result.status, 'indeterminate')
  assert.equal(result.diagnostics[0].kind, 'data-error')
})

test('cancelled Schedule instances are excluded', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 72 }],
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 72, cancelled: true }
    ]
  })
  assert.equal(result.completionPercent, 0)
})

test('shared lessons cover every corresponding group independently', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36 }, { groupId: 202, requiredHours: 36 }],
    contributions: [
      { lessonId: 1, groupId: 101, academicHours: 36 },
      { lessonId: 1, groupId: 202, academicHours: 36 }
    ]
  })
  assert.equal(result.completionPercent, 100)
  assert.equal(result.groups.length, 2)
})

test('a lesson without an audience does not cover any group', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36 }],
    contributions: []
  })
  assert.equal(result.completionPercent, 0)
  assert.equal(result.diagnostics.length, 0)
})

test('ambiguous subgroup division is never inferred from contributions', () => {
  const result = calculateGroupLoadCoverage({
    targets: [{ groupId: 101, requiredHours: 36, subgroupIds: [201, 202], subgroupsComplete: false }],
    contributions: [
      { lessonId: 1, groupId: 101, subgroupId: 201, academicHours: 36 },
      { lessonId: 2, groupId: 101, subgroupId: 202, academicHours: 36 }
    ]
  })
  assert.equal(result.completionPercent, null)
  assert.equal(result.completeness, 'incomplete')
  assert.equal(result.diagnostics[0].code, 'ambiguous-subgroup-division')
})
