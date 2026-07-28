import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('series editor saves a default room without requiring a template slot', () => {
  const editor = readFileSync('app/schedule/series/components/seriesEditor.tsx', 'utf8')
  const createActions = readFileSync('app/schedule/series/new/actions.ts', 'utf8')
  const editActions = readFileSync('app/schedule/series/[id]/actions.ts', 'utf8')

  assert.match(editor, /defaultRoomId:\s*formData\.auditoriyaRoomId/)
  assert.match(editor, /defaultRoomName:\s*formData\.auditoriya/)
  assert.match(editor, /data\.series\.defaultRoomName/)
  assert.match(editor, /templatePayload\.slots\.length === 0 && lessonRecords\.length === 0/)
  assert.doesNotMatch(editor, /!isEditMode && templatePayload\.slots\.length === 0/)
  assert.match(createActions, /room_id = @default_room_id/)
  assert.match(createActions, /room_name = @default_room_name/)
  assert.match(editActions, /defaultRoomId:\s*row\.default_room_id/)
  assert.match(editActions, /defaultRoomName:/)
})

test('unassigned board reuses the saved series room before opening the picker', () => {
  const board = readFileSync('app/schedule/board/components/ScheduleBoard.tsx', 'utf8')
  const panel = readFileSync('app/schedule/board/components/ScheduleBoardUnassignedPanel.tsx', 'utf8')
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const fetchSql = readFileSync('sql/fetch_schedule_board_unplaced_series.sql', 'utf8')
  const contextSql = readFileSync('sql/fetch_schedule_board_unplaced_series_context.sql', 'utf8')

  assert.match(board, /target\.column\.roomId \?\? item\.roomId/)
  assert.match(board, /target\.column\.roomName \?\? item\.roomName/)
  assert.match(panel, /item\.roomName \?\?/)
  assert.match(actions, /context\.defaultRoomId/)
  assert.match(actions, /context\.defaultRoomName/)
  assert.match(fetchSql, /candidate\.room_id/)
  assert.match(fetchSql, /candidate\.room_name/)
  assert.match(contextSql, /COL_LENGTH\(N'dbo\.Series', N'room_id'\)/)
})

test('default room schema migration is idempotent and keeps slots optional', () => {
  const migration = readFileSync('sql/update_series_default_room.sql', 'utf8')

  assert.match(migration, /COL_LENGTH\(N'dbo\.Series', N'room_id'\) IS NULL/)
  assert.match(migration, /ALTER TABLE dbo\.Series ADD room_id INT NULL/)
  assert.match(migration, /ALTER TABLE dbo\.Series ADD room_name NVARCHAR\(200\) NULL/)
  assert.match(migration, /FK_Series_Room/)
  assert.doesNotMatch(migration, /INSERT INTO dbo\.SeriesSlot/i)
})
