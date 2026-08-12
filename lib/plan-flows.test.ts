import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { buildExactFlowCompatibilityKey, buildPlanFlowClusters } from './plan-flows.ts'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { calculateStudentHourCoverage } from './loadCoverage.ts'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import type { PlanFlowLoadCandidate } from './plan-flow-types.ts'

function load(overrides: Partial<PlanFlowLoadCandidate> = {}): PlanFlowLoadCandidate {
  return {
    nfirm: 5, timetableId: 2190, educPlanId: 866,
    subPlanId: 1, subPlanName: 'A', subPlanNum: 1,
    compTermId: 10, codOrderId: 100, subjectId: 186, subjectName: 'Биофизика',
    classTypeId: 1, classTypeName: 'Лекция', kind: 'lecture',
    yearEnter: 2023, numTerm: 5, hoursPerWeek: 2, weeksCount: 18, totalHours: 36,
    audienceId: 1, audienceName: 'A', studentCount: 1, studentIds: [1],
    groupKeys: ['1|1'],
    groupStudentIds: [1],
    targetStudentIds: [1],
    listenerGroups: [{ subPlanId: 1, groupId: 1, groupOwner: '1', groupName: '101', studentIds: [1] }],
    targetStudentCount: 1, plannedStudentHours: 36, coveredStudentHours: 0, coveragePercent: 0,
    coveredHours: 0, requiredHours: 36, remainingHours: 36, coverageStatus: 'uncovered',
    linkedSeriesIds: [],
    prepodId: 1, prepodName: 'Иванов', replacementKind: 'NONE', specialTreatmentId: 1,
    resolutionState: 'schedulable', resolutionReason: null,
    isSchedulable: true, canCreateSeriesNow: true, needsAudienceSelection: false, notSchedulableReason: null,
    ...overrides,
    seriesAudienceAssignments: overrides.seriesAudienceAssignments ?? []
  }
}

test('groups compatible loads from different subplans despite different CompTerm and CodOrder', () => {
  const clusters = buildPlanFlowClusters([
    load(),
    load({ subPlanId: 2, compTermId: 11, codOrderId: 101, audienceId: 2, studentIds: [1, 2], groupStudentIds: [1, 2] })
  ])
  assert.equal(clusters.length, 1)
  assert.equal(clusters[0].loads.length, 2)
  assert.equal(clusters[0].distinctStudentCount, 2)
  assert.equal(clusters[0].groupCount, 1)
})

test('counts unique study groups across compatible subplans', () => {
  const clusters = buildPlanFlowClusters([
    load({ groupKeys: ['1|10', '1|11'] }),
    load({ subPlanId: 2, compTermId: 11, groupKeys: ['1|11', '1|12'] })
  ])
  assert.equal(clusters[0].groupCount, 3)
})

test('subject, class type, weekly hours and weeks split clusters', () => {
  const base = load()
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ subjectId: 187 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ classTypeId: 2 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ hoursPerWeek: 3 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ weeksCount: 16 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ timetableId: 2191 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ educPlanId: 867 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ yearEnter: 2024 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ numTerm: 6 })))
  assert.notEqual(buildExactFlowCompatibilityKey(base), buildExactFlowCompatibilityKey(load({ specialTreatmentId: 2 })))
})

test('ignores zero loads and exposes teacher, audience and coverage flags', () => {
  const clusters = buildPlanFlowClusters([
    load({ hoursPerWeek: 0 }),
    load(),
    load({ subPlanId: 2, audienceId: null, prepodId: 2, coverageStatus: 'covered', studentIds: [1], groupStudentIds: [1] })
  ])
  assert.equal(clusters.length, 1)
  assert.equal(clusters[0].loads.length, 2)
  assert.equal(clusters[0].hasTeacherConflict, true)
  assert.equal(clusters[0].hasAudienceMissing, true)
  assert.equal(clusters[0].hasCoveredLoads, true)
  assert.equal(clusters[0].distinctStudentCount, 1)
})

test('keeps replacement kinds in separate clusters', () => {
  const clusters = buildPlanFlowClusters([
    load(),
    load({ subPlanId: 2, replacementKind: 'STUDENT_CHOICE' })
  ])
  assert.equal(clusters.length, 2)
})

test('keeps a load requiring clarification as a separate non-creatable cluster', () => {
  const clusters = buildPlanFlowClusters([
    load(),
    load({ subPlanId: 2, replacementKind: 'STUDENT_CHOICE', isSchedulable: false, resolutionState: 'student_choice', resolutionReason: 'Требуется выбрать конкретную дисциплину', coverageStatus: 'not_applicable' })
  ])
  assert.equal(clusters.length, 2)
  const unresolved = clusters.find((cluster) => cluster.loads[0].resolutionState === 'student_choice')
  assert.ok(unresolved)
  assert.equal(unresolved.loads.length, 1)
  assert.equal(unresolved.loads[0].isSchedulable, false)
})

test('keeps a concrete load visible when its runtime audience is not selected yet', () => {
  const clusters = buildPlanFlowClusters([
    load({
      audienceId: null,
      audienceName: null,
      isSchedulable: false,
      notSchedulableReason: 'Состав не выбран'
    })
  ])

  assert.equal(clusters.length, 1)
  assert.equal(clusters[0].loads.length, 1)
  assert.equal(clusters[0].loads[0].resolutionState, 'schedulable')
  assert.equal(clusters[0].hasAudienceMissing, true)
})

test('does not use the small-flow threshold as a compatibility restriction', () => {
  const clusters = buildPlanFlowClusters([
    load({ studentCount: 15, studentIds: Array.from({ length: 15 }, (_, index) => index + 1), groupStudentIds: Array.from({ length: 15 }, (_, index) => index + 1) }),
    load({ subPlanId: 2, compTermId: 11, audienceId: 2, studentCount: 16, studentIds: Array.from({ length: 16 }, (_, index) => index + 20), groupStudentIds: Array.from({ length: 16 }, (_, index) => index + 20) })
  ])
  assert.equal(clusters.length, 1)
  assert.equal(clusters[0].loads.length, 2)
  assert.equal(clusters[0].distinctStudentCount, 31)
})

test('wrong people do not cover a plan load', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [1, 2],
    series: [{ actualHours: 36, studentIds: [100, 101, 102] }]
  })
  assert.deepEqual(coverage, {
    plannedStudentHours: 72,
    coveredStudentHours: 0,
    coveragePercent: 0,
    fulfilledStudentHours: 0,
    fulfillmentPercent: 0,
    excessStudentHours: 0
  })
})

test('a subset covers only its target students', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [1, 2, 3, 4],
    series: [{ actualHours: 36, studentIds: [1, 2] }]
  })
  assert.equal(coverage.coveredStudentHours, 72)
  assert.equal(coverage.coveragePercent, 50)
})

test('overlapping series expose excess while fulfillment stays capped per student', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [1, 2, 3, 4],
    series: [
      { actualHours: 36, studentIds: [1, 2] },
      { actualHours: 36, studentIds: [2, 3] }
    ]
  })
  assert.equal(coverage.coveredStudentHours, 144)
  assert.equal(coverage.coveragePercent, 100)
  assert.equal(coverage.fulfilledStudentHours, 108)
  assert.equal(coverage.fulfillmentPercent, 75)
  assert.equal(coverage.excessStudentHours, 36)
})

test('duplicate series for the same audience expose two hundred percent coverage', () => {
  const coverage = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [1, 2],
    series: [
      { actualHours: 36, studentIds: [1, 2] },
      { actualHours: 36, studentIds: [1, 2] }
    ]
  })
  assert.equal(coverage.coveredStudentHours, 144)
  assert.equal(coverage.coveragePercent, 200)
  assert.equal(coverage.fulfilledStudentHours, 72)
  assert.equal(coverage.fulfillmentPercent, 100)
  assert.equal(coverage.excessStudentHours, 72)
})

test('two PlanLoads in one series are covered independently', () => {
  const firstLoad = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [1, 2],
    series: [{ actualHours: 36, studentIds: [1, 2] }]
  })
  const secondLoad = calculateStudentHourCoverage({
    requiredHours: 36,
    targetStudentIds: [3, 4],
    series: [{ actualHours: 36, studentIds: [1, 2] }]
  })
  assert.equal(firstLoad.coveragePercent, 100)
  assert.equal(secondLoad.coveragePercent, 0)
})
