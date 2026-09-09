import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('bell schemes only provide grid guides and do not filter pool lessons', async () => {
  const [query, page, actions, globals] = await Promise.all([
    readFile(new URL('../sql/fetch_room_occupancy.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/page.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/actions.ts', import.meta.url), 'utf8'),
    readFile(new URL('../app/globals.css', import.meta.url), 'utf8')
  ])

  assert.match(query, /FROM msu_sched\.dbo\.BellSchema AS schema_item/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.x_BellSchema_ParaNum AS schema_slot/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.ParaNum AS para/)
  assert.match(query, /schema_item\.\[Name\] AS \[name\]/)
  assert.match(query, /para\.\[Number\] AS para_number/)
  assert.match(query, /load_item\.kurs AS course/)
  assert.match(page, /value=\{schema\.id\}>\{schema\.name\}<\/option>/)
  assert.doesNotMatch(page, /schema\.name} · #\{schema\.id}/)
  assert.match(page, /scheduleBoardTimeGeometry\(block, timeline\)/)
  assert.match(page, /const poolLessons = useMemo/)
  assert.doesNotMatch(page, /lesson\.bellSchemaId === bellSchemaId/)
  assert.match(page, /onChange=\{\(event\) => setBellSchemaId\(Number\(event\.target\.value\)\)\}/)
  assert.match(actions, /import mysql from '@\/lib\/mysql'/)
  assert.match(actions, /FROM building AS b/)
  assert.match(actions, /LEFT JOIN campus AS c/)
  assert.match(page, /buildingLabel\(buildingsById\.get/)
  assert.doesNotMatch(page, /<h2[^>]*>Загруженность аудиторий/)
  assert.doesNotMatch(page, /загрузок: \$\{activePool\.loadsCount/)
  assert.match(page, /xl:grid-cols-\[max-content_max-content_max-content_max-content_max-content_minmax\(136px,1fr\)\]/)
  assert.match(page, /\[field-sizing:content\]/)
  assert.match(page, /\[writing-mode:vertical-rl\] rotate-180/)
  assert.doesNotMatch(page, /left-\[120px\]/)
  assert.match(page, /\$\{lesson\.course\} курс/)
  assert.match(page, /clipPath: 'polygon\(0 0, 100% 0, 0 100%\)'/)
  assert.match(page, /clipPath: 'polygon\(100% 0, 100% 100%, 0 100%\)'/)
  assert.match(page, /linear-gradient\(to bottom right/)
  assert.doesNotMatch(page, />Верхняя<\/span>/)
  assert.doesNotMatch(page, />Нижняя<\/span>/)
  assert.match(page, /pageClassName="room-occupancy-page"/)
  assert.match(page, /className="min-h-0 flex-1 overflow-auto"/)
  assert.doesNotMatch(page, /max-h-\[calc\(100vh-/)
  assert.match(globals, /\.room-occupancy-page \{[\s\S]*?height: 100dvh;[\s\S]*?overflow: hidden;/)
  assert.match(page, /left-\[56px\][^\n]*w-\[100px\] min-w-\[100px\]/)
  assert.match(page, /absolute left-2 top-1[^>]*>\{slot\.startTime\}/)
  assert.match(page, /flex h-full items-center justify-center[^>]*>\{slot\.pairNo\} пара/)
  assert.match(page, /absolute bottom-1 left-2[^>]*>\{slot\.endTime\}/)
  assert.match(page, /report\.requestFullscreen\(\)/)
  assert.match(page, /document\.exitFullscreen\(\)/)
  assert.match(page, /document\.addEventListener\('fullscreenchange'/)
  assert.match(globals, /\.room-occupancy-report:fullscreen/)
})
