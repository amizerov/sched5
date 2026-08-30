import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  SCHEDULE_INTERCHANGE_FORMAT,
  SCHEDULE_INTERCHANGE_VERSION,
  SCHEDULE_INTERCHANGE_WARNING_CODES,
  type ScheduleInterchangeDocumentV1,
  validateScheduleInterchangeSemantics
} from './schedule-interchange-format.ts'

const schema = JSON.parse(readFileSync('schemas/ais-schedule-interchange-v1.schema.json', 'utf8'))
const example = JSON.parse(readFileSync('schemas/examples/phys-schedule-v1.json', 'utf8')) as ScheduleInterchangeDocumentV1

test('the interchange schema is versioned, strict and aligned with warning codes', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema')
  assert.equal(schema.properties.format.const, SCHEDULE_INTERCHANGE_FORMAT)
  assert.equal(schema.properties.version.const, SCHEDULE_INTERCHANGE_VERSION)
  assert.equal(schema.additionalProperties, false)
  assert.deepEqual(schema.$defs.warning.properties.code.enum, [...SCHEDULE_INTERCHANGE_WARNING_CODES])
})

test('the physical faculty example is a semantically valid portable document', () => {
  assert.equal(example.format, SCHEDULE_INTERCHANGE_FORMAT)
  assert.equal(example.version, SCHEDULE_INTERCHANGE_VERSION)
  assert.equal(example.activities.length, 1)
  assert.equal(example.activities[0].audienceKeys.length, 9)
  assert.equal(example.activities[0].placements[0].academicHours, 2)
  assert.deepEqual(validateScheduleInterchangeSemantics(example), [])
})

test('semantic validation rejects unknown resource references', () => {
  const document = structuredClone(example)
  document.activities[0].audienceKeys.push('group:999')
  document.activities[0].teacherKeys.push('teacher:unknown')
  document.activities[0].placements[0].roomKey = 'room:unknown'

  const issues = validateScheduleInterchangeSemantics(document)
  assert.deepEqual(
    issues.filter((issue) => issue.code === 'UNKNOWN_REFERENCE').map((issue) => issue.path),
    [
      'activities[0].audienceKeys[9]',
      'activities[0].teacherKeys[1]',
      'activities[0].placements[0].roomKey'
    ]
  )
})

test('semantic validation rejects invalid time, workload and recurrence', () => {
  const document = structuredClone(example)
  const placement = document.activities[0].placements[0]
  placement.startTime = '10:35'
  placement.endTime = '09:00'
  placement.academicHours = 0
  placement.recurrence = {
    kind: 'term_weeks',
    startWeek: 2,
    endWeek: 1,
    intervalWeeks: 0,
    excludedWeeks: [1, 1]
  }

  const codes = validateScheduleInterchangeSemantics(document).map((issue) => issue.code)
  assert.ok(codes.includes('INVALID_TIME_RANGE'))
  assert.ok(codes.includes('INVALID_ACADEMIC_HOURS'))
  assert.ok(codes.filter((code) => code === 'INVALID_RECURRENCE').length >= 4)
})

test('duplicate activity, resource and placement identities are explicit errors', () => {
  const document = structuredClone(example)
  document.resources.audiences.push(structuredClone(document.resources.audiences[0]))
  document.activities.push(structuredClone(document.activities[0]))
  document.activities[0].placements.push({
    ...structuredClone(document.activities[0].placements[0]),
    key: 'another-source-key'
  })

  const codes = validateScheduleInterchangeSemantics(document).map((issue) => issue.code)
  assert.ok(codes.includes('DUPLICATE_KEY'))
  assert.ok(codes.includes('DUPLICATE_PLACEMENT'))
})
