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

  assert.match(actions, /export async function moveScheduleBoardEvent/)
  assert.match(actions, /checkPlacement\(/)
  assert.match(actions, /appendScheduleAuditEvent\(/)
  assert.match(actions, /throwRowVersionConflict\('Schedule'\)/)
})

test('schedule board grid exposes draggable cards and drop targets', () => {
  const grid = readFileSync('app/schedule/board/components/ScheduleBoardGrid.tsx', 'utf8')

  assert.match(grid, /draggable/)
  assert.match(grid, /onDragOver/)
  assert.match(grid, /onDrop/)
  assert.match(grid, /onMoveEvent/)
})
