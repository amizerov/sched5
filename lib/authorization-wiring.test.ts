import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const read = (relativePath: string) =>
  readFileSync(path.join(process.cwd(), relativePath), 'utf8')

test('в коде входа нет встроенной пары admin/123', () => {
  const usersSource = read('lib/auth/users.ts')
  assert.doesNotMatch(usersSource, /login\s*===\s*['"]admin['"]/)
  assert.doesNotMatch(usersSource, /password\s*===\s*['"]123['"]/)
  assert.doesNotMatch(usersSource, /dev:admin/)
})

test('локальный вход и профиль используют только msu_sched AppUser', () => {
  const usersSource = read('lib/auth/users.ts')
  const profileSource = read('lib/auth/profile.ts')
  const migrationSource = read('sql/update_authorization_roles.sql')

  assert.match(usersSource, /getMsuSchedDbPool/)
  assert.match(usersSource, /FROM dbo\.AppUser/)
  assert.doesNotMatch(usersSource, /Firm_Manager|Firm_Insp|NewStud/)
  assert.match(profileSource, /FROM dbo\.AppUser/)
  assert.match(profileSource, /UPDATE dbo\.AppUser/)
  assert.doesNotMatch(profileSource, /FROM dbo\.Users|UPDATE dbo\.Users/)
  assert.doesNotMatch(migrationSource, /NewStud\.dbo\.Firm_(?:Manager|Insp)/)
  assert.match(migrationSource, /legacy\.status IN \(1, 10\)/)
  assert.match(
    migrationSource,
    /UPDATE dbo\.AppUser[\s\S]*SET is_active = 1[\s\S]*WHERE login = LTRIM\(RTRIM\(@bootstrap_login_for_import\)\)/
  )
})

test('роль администратора не определяется прокси по имени логина', () => {
  const proxySource = read('proxy.ts')
  assert.doesNotMatch(proxySource, /session\?*\.login\s*!==?\s*['"]admin['"]/)
  assert.match(proxySource, /подтверждает только наличие подписанной сессии/)
})

test('критические изменения расписания и серий вызывают authorize', () => {
  const timetableSource = read('app/schedule/timetable/actions.ts')
  const seriesCreateSource = read('app/schedule/series/new/actions.ts')
  const seriesEditSource = read('app/schedule/series/[id]/actions.ts')
  const commonSeriesSource = read('app/schedule/timetable/[id]/flows/actions.ts')

  assert.match(timetableSource, /permission:\s*'schedule\.set_working'/)
  assert.ok((timetableSource.match(/permission:\s*'schedule\.edit'/g) ?? []).length >= 4)
  assert.match(seriesCreateSource, /permission:\s*'schedule\.edit'/)
  assert.ok((seriesEditSource.match(/permission:\s*'schedule\.edit'/g) ?? []).length >= 2)
  assert.match(commonSeriesSource, /permission:\s*'schedule\.edit'/)
})

test('SQL-проверка получает resource context только из связей базы', () => {
  const sqlSource = read('sql/check_authorization.sql')
  assert.match(sqlSource, /Series series[\s\S]*Timetable timetable/i)
  assert.match(sqlSource, /Schedule lesson[\s\S]*Series series[\s\S]*Timetable timetable/i)
  assert.match(sqlSource, /-- APP_QUERY_START/)
})
