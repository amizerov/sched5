import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const server = readFileSync('lib/auth/user-administration.ts', 'utf8')
const actions = readFileSync('app/settings/users/actions.ts', 'utf8')
const page = readFileSync('app/settings/users/page.tsx', 'utf8')
const client = readFileSync('app/settings/users/UsersAdminClient.tsx', 'utf8')
const header = readFileSync('components/AppHeader.tsx', 'utf8')

test('user administration is available only through the protected admin authorization', () => {
  assert.match(server, /authorizeAdminUserCreation\(\)/)
  assert.match(page, /getUserAdministrationData\(\)/)
  assert.match(header, /profileLogin === 'admin'/)
  assert.match(header, /Схемы звонков/)
  assert.match(header, /Пользователи/)
})

test('user mutations are transactional and protect the admin account', () => {
  assert.match(server, /ISOLATION_LEVEL\.SERIALIZABLE/)
  assert.match(server, /Учётную запись admin нельзя изменять/)
  assert.match(server, /Учётную запись admin нельзя блокировать или удалять/)
  assert.match(server, /UPDATE dbo\.AuthSession/)
  assert.match(server, /DELETE FROM dbo\.UserRoleScope/)
  assert.match(server, /DELETE FROM dbo\.AppUser/)
  assert.match(server, /hashPassword\(password\)/)
})

test('user module has role, faculty and status filters and a separate dialog card', () => {
  assert.match(client, /Все роли/)
  assert.match(client, /Все факультеты/)
  assert.match(client, /Все состояния/)
  assert.match(client, /role="dialog"/)
  assert.match(client, /Сбросить пароль/)
  assert.match(client, /Заблокировать/)
  assert.match(client, /Удалить/)
  assert.match(actions, /saveAdminUser/)
  assert.match(actions, /setAdminUserActive/)
  assert.match(actions, /resetAdminUserPassword/)
  assert.match(actions, /deleteAdminUser/)
})
