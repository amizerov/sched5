import assert from 'node:assert/strict'
import test from 'node:test'

import type { PlanFlowLoadCandidate } from './plan-flow-types.ts'
import { buildScheduleBoardUnassignedItems } from './schedule-board-unassigned.ts'

function load(overrides: Partial<PlanFlowLoadCandidate> = {}): PlanFlowLoadCandidate {
  return {
    nfirm: 5,
    timetableId: 2204,
    educPlanId: 866,
    subPlanId: 3252,
    subPlanName: 'Основной подплан',
    subPlanNum: 0,
    compTermId: 100,
    codOrderId: 200,
    subjectId: 187,
    subjectName: 'Биохимия',
    classTypeId: 1,
    classTypeName: 'Лекция',
    kind: 'lecture',
    yearEnter: 2023,
    numTerm: 5,
    hoursPerWeek: 2,
    weeksCount: 18,
    totalHours: 36,
    audienceId: 146,
    audienceName: 'Поток 3к. 1',
    studentCount: 85,
    studentIds: [],
    groupKeys: [],
    groupStudentIds: [],
    targetStudentIds: [],
    listenerGroups: [],
    targetStudentCount: 85,
    plannedStudentHours: 3060,
    coveredStudentHours: 0,
    coveragePercent: 0,
    coveredHours: 0,
    requiredHours: 36,
    remainingHours: 36,
    coverageStatus: 'uncovered',
    linkedSeriesIds: [],
    seriesAudienceAssignments: [],
    prepodId: 10,
    prepodName: 'Иванов И.И.',
    replacementKind: 'NONE',
    resolutionState: 'schedulable',
    resolutionReason: null,
    specialTreatmentId: null,
    isSchedulable: true,
    canCreateSeriesNow: true,
    needsAudienceSelection: false,
    notSchedulableReason: null,
    ...overrides
  }
}

test('keeps only loads without complete factual coverage', () => {
  const result = buildScheduleBoardUnassignedItems([
    load({ compTermId: 1, coverageStatus: 'covered', coveragePercent: 100, remainingHours: 0 }),
    load({ compTermId: 2 }),
    load({ compTermId: 3, coverageStatus: 'partial', coveragePercent: 50, remainingHours: 18 })
  ])

  assert.equal(result.length, 2)
  assert.deepEqual(result.map((item) => item.status), ['unassigned', 'partial'])
  assert.deepEqual(result.map((item) => item.remainingHours), [36, 18])
})

test('marks unresolved loads as blocked and exposes the reason', () => {
  const [result] = buildScheduleBoardUnassignedItems([
    load({
      audienceId: null,
      audienceName: null,
      studentCount: 0,
      canCreateSeriesNow: false,
      needsAudienceSelection: true,
      notSchedulableReason: 'Нужно выбрать состав слушателей'
    })
  ])

  assert.equal(result.status, 'blocked')
  assert.equal(result.reason, 'Нужно выбрать состав слушателей')
  assert.equal(result.canCreateSeriesNow, false)
})

test('uses stable plan-load identity and does not combine different subplans', () => {
  const result = buildScheduleBoardUnassignedItems([
    load({ subPlanId: 10, subPlanName: 'Подплан 10' }),
    load({ subPlanId: 11, subPlanName: 'Подплан 11' })
  ])

  assert.equal(new Set(result.map((item) => item.key)).size, 2)
})
