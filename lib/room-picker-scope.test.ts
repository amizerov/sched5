import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const sql = readFileSync('sql/fetch_room_options.sql', 'utf8')
const rooms = readFileSync('lib/rooms.ts', 'utf8')
const action = readFileSync('app/audfond/roomActions.ts', 'utf8')
const picker = readFileSync('components/modals/RoomPicker.tsx', 'utf8')

test('manual room picker loads all faculties while preserving scoped room queries', () => {
  assert.match(sql, /@include_all = 1[\s\S]*?OR @pfid IS NULL[\s\S]*?OR r\.msu_faculty_id = @pfid/)
  assert.match(sql, /END AS preferred_for_faculty/)
  assert.match(rooms, /getMysqlRoomOptions\(preferredFacultyId, true\)/)
  assert.match(rooms, /getMysqlRoomOptions\(facultyId\)/)
  assert.match(action, /getAllRoomOptions\(facultyId\)/)
  assert.doesNotMatch(action, /getRoomOptions\(facultyId\)/)
})

test('room picker defaults to rooms owned by the current faculty and allows another building or all', () => {
  assert.match(picker, /const FACULTY_ROOMS_FILTER = '__current_faculty_rooms__'/)
  assert.match(picker, /savedBuildingFilter === LEGACY_FACULTY_BUILDINGS_FILTER[\s\S]*?FACULTY_ROOMS_FILTER/)
  assert.match(picker, /schedule\.roomPicker\.preferences\.v2/)
  assert.match(picker, /currentSaved \?\? window\.localStorage\.getItem\(legacyPreferencesStorageKey\(facultyId\)\)/)
  assert.match(picker, /filter\(\(room\) => room\.preferredForFaculty\)[\s\S]*?map\(getBuilding\)/)
  assert.match(picker, /!hasSavedPreferences[\s\S]*?preferredBuildings\.size > 0 \? FACULTY_ROOMS_FILTER : ''/)
  assert.match(picker, /<option value="">Все корпуса<\/option>/)
  assert.match(picker, /buildingOptions\.map\(\(building\) => <option/)
  assert.match(picker, /buildingFilter === FACULTY_ROOMS_FILTER && !room\.preferredForFaculty/)
})
