import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const actions = readFileSync('app/audfond/roomActions.ts', 'utf8')
const dialog = readFileSync('app/audfond/RoomEditorDialog.tsx', 'utf8')
const buildingRooms = readFileSync('app/audfond/[id]/RoomsTable.tsx', 'utf8')
const searchResults = readFileSync('app/audfond/RoomSearchResults.tsx', 'utf8')

test('room editor mutations require room management permission for the building pool', () => {
  assert.match(actions, /authorize\(\{ permission: 'room\.manage', resource: \{ type: 'room_pool', id: existingRoom\.building_id \} \}\)/)
  assert.match(actions, /WHERE room_id = \? AND is_deleted = 0 AND version = \?/)
  assert.match(actions, /version = version \+ 1/)
  assert.doesNotMatch(actions, /SET[\s\S]*?floor_min = \?/)
  assert.doesNotMatch(actions, /SET[\s\S]*?is_fit_for_disabled = \?/)
})

test('room editor changes only an existing primary capacity row', () => {
  assert.match(actions, /UPDATE room_capacity_type_pivot/)
  assert.match(actions, /AND is_primary = 1/)
  assert.doesNotMatch(actions, /INSERT INTO room_capacity_type_pivot/)
})

test('auditorium rows open the shared room editor dialog', () => {
  assert.match(dialog, /Редактор аудитории/)
  assert.match(dialog, /width: 600, height: 544/)
  assert.doesNotMatch(dialog, /<ResizeHandles/)
  assert.doesNotMatch(dialog, /room-editor-floor-min|room-editor-floor-max|маломобильных/)
  assert.match(buildingRooms, /setSelectedRoomId\(room\.room_id\)/)
  assert.match(buildingRooms, /<RoomEditorDialog/)
  assert.match(searchResults, /setSelectedRoomId\(room\.room_id\)/)
  assert.match(searchResults, /<RoomEditorDialog/)
})
