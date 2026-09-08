import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('bell schemes only provide grid guides and do not filter pool lessons', async () => {
  const [query, page, actions] = await Promise.all([
    readFile(new URL('../sql/fetch_room_occupancy.sql', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/page.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/reports/room-occupancy/actions.ts', import.meta.url), 'utf8')
  ])

  assert.match(query, /FROM msu_sched\.dbo\.BellSchema AS schema_item/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.x_BellSchema_ParaNum AS schema_slot/)
  assert.match(query, /LEFT JOIN msu_sched\.dbo\.ParaNum AS para/)
  assert.match(query, /schema_item\.\[Name\] AS \[name\]/)
  assert.match(query, /para\.\[Number\] AS para_number/)
  assert.match(query, /load_item\.kurs AS course/)
  assert.match(page, /schema\.name} · #\{schema\.id}/)
  assert.match(page, /scheduleBoardTimeGeometry\(lesson, timeline\)/)
  assert.match(page, /const poolLessons = useMemo/)
  assert.doesNotMatch(page, /lesson\.bellSchemaId === bellSchemaId/)
  assert.match(page, /onChange=\{\(event\) => setBellSchemaId\(Number\(event\.target\.value\)\)\}/)
  assert.match(actions, /import mysql from '@\/lib\/mysql'/)
  assert.match(actions, /FROM building AS b/)
  assert.match(actions, /LEFT JOIN campus AS c/)
  assert.match(page, /buildingLabel\(buildingsById\.get/)
  assert.doesNotMatch(page, /<h2[^>]*>Загруженность аудиторий/)
  assert.doesNotMatch(page, /загрузок: \$\{activePool\.loadsCount/)
  assert.match(page, /2xl:grid-cols-\[210px_170px_250px_150px_190px_minmax\(215px,1fr\)\]/)
  assert.match(page, /h-10 min-w-0 w-full rounded-md/)
  assert.match(page, /\[writing-mode:vertical-rl\] rotate-180/)
  assert.doesNotMatch(page, /left-\[120px\]/)
  assert.match(page, /\$\{lesson\.course\} курс/)
})
