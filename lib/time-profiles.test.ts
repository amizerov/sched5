import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  resolveBellSchemaForDayFromEvidence,
  resolveTimeProfileFromCandidates,
  type TimeProfileRecord
} from './time-profiles'

const migration = readFileSync('sql/create_timetable_time_profiles.sql', 'utf8')
const profileSql = readFileSync('sql/resolve_time_profile.sql', 'utf8')
const daySql = readFileSync('sql/resolve_time_profile_day.sql', 'utf8')
const formSql = readFileSync('sql/validate_education_form_id.sql', 'utf8')
const server = readFileSync('lib/time-profile-server.ts', 'utf8')
const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')

function profile(id: number, overrides: Partial<TimeProfileRecord> = {}): TimeProfileRecord {
  return {
    id,
    timetableId: 2204,
    name: `Profile ${id}`,
    educationLevelId: 2,
    courseNo: 1,
    educationFormId: 1,
    defaultBellSchemaId: 1,
    rowVersion: null,
    ...overrides
  }
}

test('1-6: DDL enforces exact/default uniqueness and rejects partial scope', () => {
  assert.match(migration, /CK_TimetableTimeProfile_Scope[\s\S]*education_level_id IS NULL[\s\S]*course_no IS NULL[\s\S]*education_form_id IS NULL[\s\S]*OR[\s\S]*education_level_id IS NOT NULL[\s\S]*course_no IS NOT NULL[\s\S]*education_form_id IS NOT NULL/)
  assert.match(migration, /CREATE UNIQUE INDEX UX_TimetableTimeProfile_Default[\s\S]*ON dbo\.TimetableTimeProfile \(timetable_id\)[\s\S]*WHERE education_level_id IS NULL/)
  assert.match(migration, /CREATE UNIQUE INDEX UX_TimetableTimeProfile_Exact[\s\S]*timetable_id,[\s\S]*education_level_id,[\s\S]*course_no,[\s\S]*education_form_id[\s\S]*WHERE education_level_id IS NOT NULL/)
  assert.doesNotMatch(migration, /UNIQUE\s*\([^)]*course_no\s*\)/i)
  assert.doesNotMatch(migration, /UNIQUE\s*\([^)]*education_level_id\s*\)/i)
  assert.doesNotMatch(migration, /UNIQUE\s*\([^)]*education_form_id\s*\)/i)
})

test('migration is idempotent, has canonical FKs, and performs no data writes', () => {
  assert.match(migration, /OBJECT_ID\(N'dbo\.TimetableTimeProfile', N'U'\) IS NULL/)
  assert.match(migration, /OBJECT_ID\(N'dbo\.TimetableTimeProfileDay', N'U'\) IS NULL/)
  assert.match(migration, /REFERENCES dbo\.Timetable\(id\)/)
  assert.match(migration, /REFERENCES dbo\.Educ_Level\(id\)/)
  assert.match(migration, /REFERENCES dbo\.BellSchema\(id\)/)
  assert.doesNotMatch(migration, /REFERENCES\s+NewStud/i)
  assert.doesNotMatch(migration, /^\s*(?:INSERT|UPDATE|DELETE|MERGE)\s/mi)
})

test('7-10: exact wins, default is fallback, and missing profiles stay unresolved', () => {
  const exact = profile(1)
  const fallback = profile(2, { educationLevelId: null, courseNo: null, educationFormId: null })
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [exact], defaultProfiles: [fallback]
  }).status, 'exact')
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [], defaultProfiles: [fallback]
  }).status, 'default')
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [], defaultProfiles: []
  }).status, 'unresolved')
})

test('defensive resolution reports duplicate exact/default profiles as ambiguous', () => {
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [profile(1), profile(2)], defaultProfiles: []
  }).status, 'ambiguous')
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [],
    defaultProfiles: [profile(3), profile(4)]
  }).status, 'ambiguous')
})

test('11: unresolved scope may use timetable default with an explicit warning', () => {
  const result = resolveTimeProfileFromCandidates({
    scopeStatus: 'unresolved',
    defaultProfiles: [profile(2, { educationLevelId: null, courseNo: null, educationFormId: null })]
  })
  assert.equal(result.status, 'default')
  assert.deepEqual(result.warnings, ['scope_unresolved'])
  if (result.status === 'default') assert.equal(result.resolutionSource, 'timetable_default_without_exact_scope')
})

test('12: ambiguous scope never applies a default profile', () => {
  assert.deepEqual(resolveTimeProfileFromCandidates({ scopeStatus: 'ambiguous' }), {
    status: 'ambiguous_scope', resolutionSource: null, profile: null,
    reason: 'ambiguous_scope', warnings: []
  })
})

test('13-16: day resolution distinguishes default, override, no guides and unresolved day', () => {
  const base = {
    profileFound: true,
    hasDayRow: false,
    dayBellSchemaId: null,
    defaultBellSchemaId: 1,
    effectiveBellSchemaId: 1,
    effectiveBellSchemaName: 'Standard',
    slots: [{ paraNumId: 11, paraNum: 1, startTime: '08:30', endTime: '10:00' }]
  }
  assert.equal(resolveBellSchemaForDayFromEvidence(base).source, 'profile_default')
  assert.equal(resolveBellSchemaForDayFromEvidence({
    ...base, hasDayRow: true, dayBellSchemaId: 2, effectiveBellSchemaId: 2
  }).source, 'day_override')
  assert.equal(resolveBellSchemaForDayFromEvidence({
    ...base, hasDayRow: true, dayBellSchemaId: null, effectiveBellSchemaId: null,
    effectiveBellSchemaName: null, slots: []
  }).status, 'no_guides')
  assert.equal(resolveBellSchemaForDayFromEvidence({
    ...base, defaultBellSchemaId: null, effectiveBellSchemaId: null,
    effectiveBellSchemaName: null, slots: []
  }).status, 'unresolved_day')
})

test('17-18: schemas retain their own times and resolver uses ParaNum.id, not slot index', () => {
  const first = resolveBellSchemaForDayFromEvidence({
    profileFound: true, hasDayRow: false, dayBellSchemaId: null,
    defaultBellSchemaId: 1, effectiveBellSchemaId: 1, effectiveBellSchemaName: 'A',
    slots: [{ paraNumId: 37, paraNum: 1, startTime: '08:30', endTime: '10:00' }]
  })
  const second = resolveBellSchemaForDayFromEvidence({
    profileFound: true, hasDayRow: true, dayBellSchemaId: 2,
    defaultBellSchemaId: 1, effectiveBellSchemaId: 2, effectiveBellSchemaName: 'B',
    slots: [{ paraNumId: 37, paraNum: 1, startTime: '09:00', endTime: '10:30' }]
  })
  assert.equal(first.status === 'resolved' ? first.slots[0].startTime : null, '08:30')
  assert.equal(second.status === 'resolved' ? second.slots[0].startTime : null, '09:00')
  assert.equal(second.status === 'resolved' ? second.slots[0].paraNumId : null, 37)
  assert.match(daySql, /paraNum\.id = bellSlot\.paraNum_id/)
  assert.doesNotMatch(daySql, /slot_index/i)
})

test('server resolvers are read-only, reuse SeriesTimeScope and validate NewStud education form', () => {
  assert.match(server, /resolveSeriesTimeScope\(seriesId\)/)
  assert.match(server, /resolveSeriesEducationalPlans\(seriesId\)/)
  assert.match(formSql, /NewStud|USE \[NewStud\]/)
  assert.match(formSql, /dbo\.Form_Education/)
  for (const source of [profileSql, daySql, formSql]) {
    assert.match(source, /DECLARE @/)
    assert.doesNotMatch(source, /OPENJSON|ISJSON|TRY_CONVERT/i)
    assert.doesNotMatch(source, /^\s*(?:INSERT|UPDATE|DELETE|MERGE)\s/mi)
  }
})

test('TimeProfile is not connected to Series Editor during the persistence stage', () => {
  assert.doesNotMatch(editor, /resolveTimeProfile|resolveBellSchemaForDay|time-profile-server/)
})
