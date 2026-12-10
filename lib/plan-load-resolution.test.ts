import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { classifyPlanLoadResolution, getPlanLoadCreationError } from './plan-load-resolution.ts'

const classify = (overrides: Record<string, unknown> = {}) => classifyPlanLoadResolution({
  substitute: 0, specialTreatmentId: 1, subjectOrderSubst: 0, supProperty: 0, ...overrides
})

test('classifies MFK student choice', () => assert.equal(classify({ substitute: 1, specialTreatmentId: 9 }).state, 'student_choice'))
test('classifies ordinary student choice', () => assert.equal(classify({ substitute: 1 }).state, 'student_choice'))
test('classifies functional replacement', () => assert.equal(classify({ substitute: 2 }).state, 'functional_replacement'))
test('classifies replacement row', () => assert.equal(classify({ subjectOrderSubst: 1 }).state, 'replacement'))
test('classifies technical placeholder first', () => assert.equal(classify({ substitute: 1, supProperty: 55 }).state, 'technical_placeholder'))
test('classifies a concrete discipline as schedulable', () => assert.deepEqual(classify(), { state: 'schedulable', requiresClarification: false, isSchedulable: true, reason: null }))
test('server creation error blocks unresolved load', () => assert.match(getPlanLoadCreationError(classify({ substitute: 1 })) ?? '', /^Нельзя создать занятие:/))
test('real MFK flag combination requires student choice', () => {
  const resolution = classify({
    substitute: 1,
    specialTreatmentId: 9,
    subjectOrderSubst: true,
    supProperty: 0,
    subjectId: 25621
  })
  assert.equal(resolution.state, 'student_choice')
  assert.equal(resolution.isSchedulable, false)
})

test('real generic foreign-language flag combination requires student choice', () => {
  const resolution = classify({
    substitute: 1,
    specialTreatmentId: 8,
    subjectOrderSubst: true,
    supProperty: 0,
    subjectId: 98
  })
  assert.equal(resolution.state, 'student_choice')
  assert.equal(resolution.isSchedulable, false)
})

test('real concrete English discipline flag combination is schedulable', () => {
  const resolution = classify({
    substitute: 0,
    specialTreatmentId: 1,
    subjectOrderSubst: false,
    supProperty: 0,
    subjectId: 32505
  })
  assert.equal(resolution.state, 'schedulable')
  assert.equal(getPlanLoadCreationError(resolution), null)
})

test('real concrete French discipline flag combination is schedulable', () => {
  const resolution = classify({
    substitute: 0,
    specialTreatmentId: 8,
    subjectOrderSubst: false,
    supProperty: 0,
    subjectId: 134
  })
  assert.equal(resolution.state, 'schedulable')
  assert.equal(getPlanLoadCreationError(resolution), null)
})
