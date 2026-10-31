import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (file: string) => readFileSync(file, 'utf8')

test('Schedule permits a lesson without a main teacher', () => {
  const migration = read('sql/make_schedule_prepod_nullable.sql')

  assert.match(migration, /ALTER TABLE dbo\.Schedule ALTER COLUMN prepod_id INT NULL/i)
  assert.match(migration, /COLUMNPROPERTY\(OBJECT_ID\(N'dbo\.Schedule'\), N'prepod_id', 'AllowsNull'\) = 0/i)
})

test('both series save paths retain NULL as the main teacher of a lesson', () => {
  const create = read('app/schedule/series/new/actions.ts')
  const edit = read('app/schedule/series/[id]/actions.ts')

  assert.match(create, /scheduleReq\.input\('prepod_id', sql\.Int, lessonPrepodId\)/)
  assert.match(create, /INSERT INTO msu_sched\.dbo\.Schedule \([\s\S]*?@prepod_id/i)
  assert.match(edit, /prepod_id INT NULL/i)
  assert.match(edit, /prepod_id = source\.prepod_id/i)
})
