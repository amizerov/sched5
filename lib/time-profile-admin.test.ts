import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildTimeProfileDaysXml,
  TIME_PROFILE_DAYS,
  validateTimeProfileReferenceEvidence,
  validateTimeProfileInput,
  type TimeProfileMutationInput
} from './time-profile-admin-model'
import { resolveBellSchemaForDayFromEvidence, resolveTimeProfileFromCandidates } from './time-profiles'

const actions = readFileSync('app/schedule/timetable/[id]/time-profiles/actions.ts', 'utf8')
const client = readFileSync('app/schedule/timetable/[id]/time-profiles/TimeProfilesClient.tsx', 'utf8')
const editor = readFileSync('app/schedule/timetable/[id]/TimetableEditor.tsx', 'utf8')
const createSql = readFileSync('sql/create_timetable_time_profile.sql', 'utf8')
const updateSql = readFileSync('sql/update_timetable_time_profile.sql', 'utf8')
const deleteSql = readFileSync('sql/delete_timetable_time_profile.sql', 'utf8')
const fetchSql = readFileSync('sql/fetch_timetable_time_profiles.sql', 'utf8')
const migration = readFileSync('sql/create_timetable_time_profiles.sql', 'utf8')

function input(overrides: Partial<TimeProfileMutationInput> = {}): TimeProfileMutationInput {
  return {
    timetableId: 2204,
    name: 'Основной профиль',
    scopeKind: 'default',
    educationLevelId: null,
    courseNo: null,
    educationFormId: null,
    defaultBellSchemaId: 1,
    days: TIME_PROFILE_DAYS.map((dayOfWeek) => ({ dayOfWeek, mode: 'default', bellSchemaId: null })),
    ...overrides
  }
}

test('create default accepts only an entirely null scope', () => {
  assert.equal(validateTimeProfileInput(input()).success, true)
  assert.deepEqual(validateTimeProfileInput(input({ educationLevelId: 2 })), {
    success: false,
    message: 'У профиля по умолчанию уровень, курс и форма должны быть пустыми.'
  })
})

test('create exact requires level course and form and accepts a complete scope', () => {
  assert.equal(validateTimeProfileInput(input({ scopeKind: 'exact' })).success, false)
  const result = validateTimeProfileInput(input({
    scopeKind: 'exact', educationLevelId: 2, courseNo: 1, educationFormId: 1
  }))
  assert.equal(result.success, true)
  if (result.success) assert.equal(result.value.courseNo, 1)
})

test('day default is omitted while override and explicit no guides are persisted distinctly', () => {
  const result = validateTimeProfileInput(input({
    days: TIME_PROFILE_DAYS.map((dayOfWeek) => dayOfWeek === 2
      ? { dayOfWeek, mode: 'schema', bellSchemaId: 4 }
      : dayOfWeek === 5
        ? { dayOfWeek, mode: 'no_guides', bellSchemaId: null }
        : { dayOfWeek, mode: 'default', bellSchemaId: null })
  }))
  assert.equal(result.success, true)
  if (!result.success) return
  const xml = buildTimeProfileDaysXml(result.value.days)
  assert.doesNotMatch(xml, /dayOfWeek="0"/)
  assert.match(xml, /dayOfWeek="2" mode="schema" bellSchemaId="4"/)
  assert.match(xml, /dayOfWeek="5" mode="no_guides"/)
  assert.doesNotMatch(xml, /dayOfWeek="5"[^>]*bellSchemaId/)
})

test('duplicate default and exact profiles have explicit prechecks and unique-index fallbacks', () => {
  assert.match(createSql, /51110[\s\S]*профиль по умолчанию/i)
  assert.match(createSql, /51111[\s\S]*уровня, курса и формы/i)
  assert.match(updateSql, /id <> @profile_id[\s\S]*51110/i)
  assert.match(actions, /UX_TimetableTimeProfile_Default|51110/)
  assert.match(actions, /UX_TimetableTimeProfile_Exact|51111/)
})

test('browser references are validated on the server before a mutation', () => {
  assert.match(actions, /validateTimeProfileInput\(input\)/)
  assert.match(actions, /validateTimeProfileReferences\(validation\.value\)/)
  assert.match(actions, /authorize\([\s\S]*schedule\.edit/)
  assert.match(readFileSync('lib/time-profile-admin-server.ts', 'utf8'), /validateEducationFormId/)
  assert.match(readFileSync('sql/validate_time_profile_references.sql', 'utf8'), /dbo\.Timetable/)
  assert.match(readFileSync('sql/validate_time_profile_references.sql', 'utf8'), /dbo\.Educ_Level/)
  assert.match(readFileSync('sql/validate_time_profile_references.sql', 'utf8'), /dbo\.BellSchema/)
})

test('invalid timetable level form and bell schema have distinct validation errors', () => {
  const valid = {
    timetableExists: true,
    educationLevelExists: true,
    educationFormExists: true,
    missingBellSchemaCount: 0
  }
  assert.equal(validateTimeProfileReferenceEvidence({ ...valid, timetableExists: false }), 'Расписание не найдено.')
  assert.equal(validateTimeProfileReferenceEvidence({ ...valid, educationLevelExists: false }), 'Уровень образования не найден.')
  assert.equal(validateTimeProfileReferenceEvidence({ ...valid, educationFormExists: false }), 'Форма обучения не найдена.')
  assert.equal(validateTimeProfileReferenceEvidence({ ...valid, missingBellSchemaCount: 1 }), 'Одна или несколько схем звонков не найдены.')
  assert.equal(validateTimeProfileReferenceEvidence(valid), null)
})

test('update and delete use optimistic row-version checks', () => {
  assert.match(updateSql, /row_version = @expected_row_version/)
  assert.match(updateSql, /OUTPUT INSERTED\.id, INSERTED\.row_version/)
  assert.match(deleteSql, /row_version = @expected_row_version/)
  assert.match(actions, /ROW_VERSION_CONFLICT/)
})

test('delete targets only the profile and relies on the day-only cascade', () => {
  assert.match(deleteSql, /DELETE FROM dbo\.TimetableTimeProfile\b/)
  assert.doesNotMatch(deleteSql, /DELETE FROM dbo\.TimetableTimeProfileDay/)
  assert.match(migration, /TimetableTimeProfileDay_Profile[\s\S]*ON DELETE CASCADE/)
  assert.doesNotMatch(migration, /TimetableTimeProfile_(?:Timetable|EducLevel|DefaultBellSchema)[\s\S]{0,120}ON DELETE CASCADE/)
})

test('CRUD rows remain compatible with exact/default and day resolvers', () => {
  const profile = {
    id: 10, timetableId: 2204, name: 'Exact', educationLevelId: 2 as const,
    courseNo: 1, educationFormId: 1, defaultBellSchemaId: 1, rowVersion: '0000000000000001'
  }
  assert.equal(resolveTimeProfileFromCandidates({
    scopeStatus: 'resolved', exactProfiles: [profile], defaultProfiles: []
  }).status, 'exact')
  assert.equal(resolveBellSchemaForDayFromEvidence({
    profileFound: true,
    hasDayRow: true,
    dayBellSchemaId: 2,
    defaultBellSchemaId: 1,
    effectiveBellSchemaId: 2,
    effectiveBellSchemaName: 'Биофак 1',
    slots: []
  }).source, 'day_override')
  assert.match(fetchSql, /TimetableTimeProfileDay/)
  assert.match(fetchSql, /NewStud\.dbo\.Form_Education/)
})

test('TimeProfile management has its own timetable route and does not connect to Series Editor', () => {
  assert.match(editor, /time-profiles/)
  assert.match(client, /Без нормативной сетки/)
  const seriesEditor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  assert.doesNotMatch(seriesEditor, /resolveTimeProfileForSeries|TimetableTimeProfile/)
})
