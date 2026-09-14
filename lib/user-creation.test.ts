import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  isUserCreatorLogin,
  validateNewUser,
  type NewUserInput
} from './auth/user-creation-core.ts'

const validInput: NewUserInput = {
  login: 'i.ivanov',
  fio: 'Иванов Иван Иванович',
  email: 'i.ivanov@msu.ru',
  phone: '+7 999 000-00-00',
  password: 'temporary-password',
  confirmPassword: 'temporary-password',
  roleCode: 'faculty_dispatcher',
  scopeType: 'faculty',
  scopeId: 5,
  facultyId: null
}

test('экран создания пользователей закреплён за логином admin', () => {
  assert.equal(isUserCreatorLogin('admin'), true)
  assert.equal(isUserCreatorLogin(' Admin '), true)
  assert.equal(isUserCreatorLogin('administrator'), false)

  const serverSource = readFileSync('lib/auth/user-creation.ts', 'utf8')
  const actionSource = readFileSync('app/admin/users/actions.ts', 'utf8')
  const pageSource = readFileSync('app/admin/users/page.tsx', 'utf8')
  assert.match(serverSource, /authorize\(\{ permission: 'users\.manage' \}\)/)
  assert.match(serverSource, /isUserCreatorLogin\(actor\.login\)/)
  assert.match(actionSource, /authorizeAdminUserCreation\(\)/)
  assert.match(pageSource, /authorizeAdminUserCreation\(\)/)
})

test('валидатор требует согласованные пароль и область доступа', () => {
  assert.deepEqual(validateNewUser(validInput), {})

  const invalid = validateNewUser({
    ...validInput,
    login: 'bad login',
    password: 'short',
    confirmPassword: 'other',
    scopeId: null
  })
  assert.ok(invalid.login)
  assert.ok(invalid.password)
  assert.ok(invalid.confirmPassword)
  assert.ok(invalid.scopeId)
})

test('область университета не принимает scope ID', () => {
  assert.deepEqual(validateNewUser({
    ...validInput,
    scopeType: 'university',
    scopeId: null
  }), {})
  assert.ok(validateNewUser({
    ...validInput,
    scopeType: 'university',
    scopeId: 1
  }).scopeId)
})

test('создание пользователя параметризовано и выполняется одной транзакцией', () => {
  const source = readFileSync('lib/auth/user-creation.ts', 'utf8')
  assert.match(source, /ISOLATION_LEVEL\.SERIALIZABLE/)
  assert.match(source, /INSERT INTO dbo\.AppUser/)
  assert.match(source, /INSERT INTO dbo\.UserRoleScope/)
  assert.match(source, /hashPassword\(input\.password\)/)
  assert.match(source, /\.input\('login'/)
  assert.doesNotMatch(source, /NewStud|MYSQL|dbo\.Users/)
})
