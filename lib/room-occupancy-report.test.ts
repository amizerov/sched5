import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { ROOM_OCCUPANCY_BUILDING, ROOM_OCCUPANCY_ROWS, ROOM_OCCUPANCY_SOURCE_FILE, buildDemoRoomLessons } from './mock-room-occupancy.ts'

test('room occupancy mock contains exactly the unique non-empty rooms from the supplied first-course CSV', () => {
  assert.equal(ROOM_OCCUPANCY_SOURCE_FILE, 'Расписание_1 курс.csv')
  assert.equal(ROOM_OCCUPANCY_ROWS.length, 40)
  assert.equal(new Set(ROOM_OCCUPANCY_ROWS.map((row) => row.room)).size, 40)
  assert.deepEqual(ROOM_OCCUPANCY_ROWS.map((row) => row.room), [
    '1205', '1206', '1207', '1208', '1212', '1213', '1225', '1226а', '1226б', '1402',
    '1403', '1408', '1413', '1414', '1415', '1503', '1604', '1610', '1624', '405',
    '406', '407', '409', '410', '416', '425', '426', '429', '437', '445', '446', '447',
    '448', '449', '464', '469', '473', '474', 'П3', 'Южная физическая аудитория'
  ])
})

test('source-backed attributes stay distinct from demo occupancy metrics', () => {
  assert.equal(ROOM_OCCUPANCY_BUILDING, 'ГЗ')
  for (const row of ROOM_OCCUPANCY_ROWS) {
    assert.equal(row.building, 'ГЗ')
    assert.equal(row.capacity, null)
    assert.equal(row.department, null)
    assert.ok(row.sourceRowCount > 0)
    assert.ok(row.lessons > 0)
    assert.ok(row.occupiedHours > 0)
    assert.ok(row.timeUtilization >= 0 && row.timeUtilization <= 100)
    assert.equal(row.capacityUtilization, null)
    assert.equal(row.dailyUtilization.length, 6)
    assert.deepEqual(buildDemoRoomLessons(row), buildDemoRoomLessons(row))
  }
})

test('room occupancy report is registered in the report header and help', () => {
  const page = readFileSync('app/reports/room-occupancy/RoomOccupancyPageClient.tsx', 'utf8')
  const bindingEditor = readFileSync('app/reports/room-occupancy/RoomBindingDialog.tsx', 'utf8')
  const sidebar = readFileSync('components/AppSidebar.tsx', 'utf8')
  const header = readFileSync('components/AppHeader.tsx', 'utf8')
  const help = readFileSync('lib/helpNavigation.ts', 'utf8')
  const freeRoomHelp = readFileSync('docs/user-guide/free-room-search.md', 'utf8')
  assert.match(page, /pageClassName="room-occupancy-page"/)
  assert.match(page, /slug="room-occupancy-report"/)
  assert.match(page, /RoomBindingDialog/)
  assert.match(bindingEditor, /Сопоставление аудитории/)
  assert.doesNotMatch(sidebar, /href: '\/reports\/room-occupancy'/)
  assert.match(sidebar, /pathname === '\/reports\/room-occupancy'/)
  assert.match(header, /pathname === '\/reports\/room-occupancy'/)
  assert.match(header, /Разделы аудиторного фонда/)
  assert.match(header, /Аудиторный фонд/)
  assert.match(header, /Загруженность аудиторий/)
  assert.match(header, /app-auditorium-tab-active/)
  assert.match(header, /border-transparent bg-gradient-to-b from-\[#fdfdfb\] via-\[#fffdf7\] to-\[var\(--app-bg\)\]/)
  assert.match(header, /bg-gradient-to-b from-transparent via-\[#ece9df\]\/20 to-\[#d8d2ba\]\/30/)
  assert.match(header, /bg-\[#d8d2ba\]\/25/)
  assert.doesNotMatch(header, /bg-\[#ab9850\]/)
  assert.match(help, /room-occupancy-report/)
  assert.match(help, /free-room-search/)
  assert.match(freeRoomHelp, /# Поиск свободной аудитории/)
  assert.match(freeRoomHelp, /## Проверка разовой даты в SSMS/)
  assert.match(freeRoomHelp, /## Проверка пересечений в SSMS/)
})
