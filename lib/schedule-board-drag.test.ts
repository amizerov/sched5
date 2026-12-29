import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

test('schedule board fetch returns row versions for safe drag-and-drop', () => {
  const sql = readFileSync('sql/fetch_schedule_board.sql', 'utf8')

  assert.match(sql, /sc\.row_version/i)
  assert.match(sql, /schedule_refs/i)
  assert.match(
    sql,
    /CONVERT\(VARCHAR\(16\),\s*CONVERT\(VARBINARY\(8\),\s*row_version\),\s*2\)/i,
    'SQL Server timestamp/rowversion must first be converted to varbinary before hexadecimal serialization'
  )
})

test('drag-and-drop uses the same placement validator as series editing', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const previewSql = readFileSync('sql/preview_schedule_board_move.sql', 'utf8')

  assert.match(actions, /export async function previewScheduleBoardMove/)
  assert.match(actions, /getPreviewScheduleBoardMoveSql/)
  assert.match(actions, /export async function moveScheduleBoardEvent/)
  assert.match(actions, /checkPlacement\(/)
  assert.match(actions, /appendScheduleAuditEvent\(/)
  assert.match(actions, /throwRowVersionConflict\('Schedule'\)/)
  assert.match(previewSql, /DECLARE @refs_xml/i)
  assert.match(previewSql, /-- APP_QUERY_BEGIN/)
  assert.match(previewSql, /schedule\.row_version\s*=\s*expected\.expected_row_version/i)
})

test('schedule board grid exposes draggable cards and drop targets', () => {
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')
  const panel = readFileSync('app/schedule/board/components/ScheduleBoardUnassignedPanel.tsx', 'utf8')
  const board = readFileSync('app/schedule/board/components/ScheduleBoard.tsx', 'utf8')

  assert.match(grid, /draggable/)
  assert.match(grid, /onDragOver/)
  assert.match(grid, /onDragEnter/)
  assert.match(grid, /onDrop/)
  assert.match(grid, /onPreviewMove/)
  assert.match(grid, /onMoveEvent/)
  assert.match(grid, /onPreviewPlaceSeries/)
  assert.match(grid, /onPlaceSeries/)
  assert.match(grid, /resolveDropTargetAtPointer/)
  assert.match(grid, /getBoundingClientRect\(\)/)
  assert.doesNotMatch(grid, /pointerEvents: activeDragged/)
  assert.match(panel, /draggable=\{item\.status !== 'blocked'\}/)
  assert.match(panel, /onDragStart\?\.\(item\)/)
  assert.match(board, /setPendingRoomPlacement\(\{ item, target, view \}\)/)
  assert.match(board, /<RoomPicker/)
  assert.match(board, /handlePlacementRoomSelect/)
})

test('drop target explains checking, allowed and blocked placement before drop', () => {
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')

  assert.match(grid, /status:\s*'checking'\s*\|\s*'allowed'\s*\|\s*'blocked'/)
  assert.match(grid, /Проверка ограничений…/)
  assert.match(grid, /bg-\[#eaf8ef\]/)
  assert.match(grid, /bg-\[#fff1f2\]/)
  assert.match(grid, /dropPreview\.status !== 'allowed'/)
  assert.match(grid, /Допустимые варианты:/)
  assert.match(grid, /alternative\.kind === 'time'/)
})

test('drop preview is stable and dropping into the source cell is a no-op', () => {
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')

  assert.match(grid, /activeDropKey === key && dropPreview\?\.key === key/)
  assert.match(grid, /pointer-events-none absolute/)
  assert.doesNotMatch(grid, /onDragLeave=/)
  assert.match(grid, /event\.dayOfWeek === target\.dayOfWeek/)
  assert.match(grid, /event\.startTime === target\.startTime/)
  assert.match(grid, /event\.endTime === target\.endTime/)
  assert.doesNotMatch(grid, /event\.pairNumber === target\.pairNumber/)
  assert.match(grid, /Занятие уже находится в этой ячейке/)
})

test('blocked drag preview searches reason-aware time and room alternatives', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')

  assert.match(actions, /findTimeAlternatives/)
  assert.match(actions, /findRoomAlternatives/)
  assert.match(actions, /ROOM_OVERLAP/)
  assert.match(actions, /alternativeSlots/)
  assert.match(actions, /rankBoardRoomCandidates/)
})

test('capacity warnings are surfaced without preventing a board drop', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')
  const board = readFileSync('app/schedule/board/components/ScheduleBoard.tsx', 'utf8')

  assert.match(actions, /allowed: hardMessages.length === 0,[\s\S]*?hasCapacityWarning: capacityWarnings.size > 0/)
  assert.match(actions, /allowed: messages.length === 0,\s+hasCapacityWarning: capacityWarnings.length > 0/)
  assert.match(grid, /status: result.allowed \? 'allowed' : 'blocked',[\s\S]*?hasCapacityWarning: result.hasCapacityWarning/)
  assert.match(board, /showRoomCapacityWarning\(result.message, result.capacityWarnings\)/)
})

test('unassigned series placement validates every occurrence and writes one template slot', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const contextSql = readFileSync('sql/fetch_schedule_board_unplaced_series_context.sql', 'utf8')
  const placementSql = readFileSync('sql/place_schedule_board_unplaced_series.sql', 'utf8')

  assert.match(actions, /export async function previewScheduleBoardUnassignedSeries/)
  assert.match(actions, /export async function placeScheduleBoardUnassignedSeries/)
  assert.match(actions, /buildScheduleBoardUnassignedOccurrences/)
  assert.match(actions, /checkUnassignedSeriesOccurrences/)
  assert.match(actions, /checkPlacement\(/)
  assert.match(actions, /Первичное размещение занятия в сетке расписания/)
  assert.match(contextSql, /series\.row_version/i)
  assert.match(contextSql, /NOT EXISTS[\s\S]*SeriesSlot/i)
  assert.match(contextSql, /NOT EXISTS[\s\S]*Schedule/i)
  assert.match(placementSql, /INSERT INTO dbo\.SeriesSlot/i)
  assert.match(placementSql, /MERGE dbo\.Schedule/i)
  assert.match(actions, /Перед размещением занятия выберите аудиторию/)
  assert.match(actions, /rollbackCode !== 'EABORT'/)
  assert.match(placementSql, /x_Schedule_Prepod/i)
  assert.match(placementSql, /x_Schedule_Audience/i)
})

test('teacherless series can be placed without weakening other placement checks', () => {
  const actions = readFileSync('app/schedule/board/actions.ts', 'utf8')
  const queueSql = readFileSync('sql/fetch_schedule_board_unplaced_series.sql', 'utf8')
  const placementSql = readFileSync('sql/check_schedule_placement.sql', 'utf8')

  assert.match(actions, /mainPrepodId: number \| null/)
  assert.doesNotMatch(actions, /if \(!context\.teacherIds\.length\) return/)
  assert.match(actions, /input\('teacher_ids_xml', sql\.NVarChar\(sql\.MAX\), resourceIdsXml\(context\.teacherIds, 'teacher'\)\)/)
  assert.match(queueSql, /CASE[\s\S]*audience_list\.audience_ids[\s\S]*AS missing_reason/i)
  assert.match(placementSql, /@teacher_ids_xml\s+NVARCHAR\(MAX\)/i)
  assert.match(placementSql, /@audience_ids_xml\s+NVARCHAR\(MAX\)/i)
})
