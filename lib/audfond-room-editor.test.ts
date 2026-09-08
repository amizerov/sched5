import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const actions = readFileSync('app/audfond/roomActions.ts', 'utf8')
const dialog = readFileSync('app/audfond/RoomEditorDialog.tsx', 'utf8')
const buildingRooms = readFileSync('app/audfond/[id]/RoomsTable.tsx', 'utf8')
const searchResults = readFileSync('app/audfond/RoomSearchResults.tsx', 'utf8')

test('room editor mutations require room management permission for the building pool', () => {
  assert.match(actions, /authorize\(\{ permission: 'room\.manage', resource: \{ type: 'room_pool', id: buildingId \} \}\)/)
  assert.match(actions, /WHERE room_id = \? AND is_deleted = 0 AND version = \?/)
  assert.match(actions, /version = version \+ 1/)
  assert.match(actions, /floor_min = \?, floor_max = \?/)
  assert.match(actions, /\[roomNumber, roomName, floor, floor, area/)
  assert.doesNotMatch(actions, /SET[\s\S]*?is_fit_for_disabled = \?/)
})

test('room editor updates or creates one primary capacity row', () => {
  assert.match(actions, /UPDATE room_capacity_type_pivot/)
  assert.match(actions, /AND is_primary = 1/)
  assert.match(actions, /INSERT INTO room_capacity_type_pivot/)
  assert.match(actions, /VALUES \(\?, \?, \?, 0, 1\)/)
})

test('new auditorium is added only inside the selected building', () => {
  assert.match(buildingRooms, /Добавить аудиторию/)
  assert.match(buildingRooms, /newBuilding=\{isAddingRoom \? \{ id: buildingId, name: buildingName \} : null\}/)
  assert.match(actions, /INSERT INTO room/)
  assert.match(actions, /room_status_id/)
  assert.match(actions, /room_type_id/)
})

test('auditorium rows open the shared room editor dialog', () => {
  assert.match(dialog, /Редактор аудитории/)
  assert.match(dialog, /width: 600, height: 544/)
  assert.match(dialog, /storageKey: 'audfond\.roomEditorDialog\.v2'/)
  assert.match(dialog, /<ResizeHandles onResizeMouseDown=\{handleResizeMouseDown\}/)
  assert.match(dialog, /style=\{windowStyle\}/)
  assert.match(dialog, /room-editor-floor/)
  assert.match(dialog, />Этаж<\/label>/)
  assert.match(dialog, />Вместимость<\/label>/)
  assert.doesNotMatch(dialog, /room-editor-floor-min|room-editor-floor-max|Основная вместимость|маломобильных/)
  assert.match(buildingRooms, /setSelectedRoomId\(room\.room_id\)/)
  assert.match(buildingRooms, /<RoomEditorDialog/)
  assert.match(searchResults, /setSelectedRoomId\(room\.room_id\)/)
  assert.match(searchResults, /<RoomEditorDialog/)
  assert.doesNotMatch(buildingRooms, /SortHeader sort="accessibility"/)
  assert.doesNotMatch(searchResults, /'Доступность'/)
})
