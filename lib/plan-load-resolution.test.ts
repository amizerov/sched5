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
test('server creation error blocks unresolved load', () => assert.match(getPlanLoadCreationError(classify({ substitute: 1 })) ?? '', /^Нельзя создать серию:/))
test('concrete English-like discipline is not blocked', () => assert.equal(getPlanLoadCreationError(classify({ subjectId: 83 })), null))
