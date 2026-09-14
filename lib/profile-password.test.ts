import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import { validatePasswordChange } from './auth/password-change-core.ts'

test('смена пароля требует текущий пароль и совпадающее подтверждение', () => {
  assert.deepEqual(validatePasswordChange({
    currentPassword: 'old-password',
    newPassword: 'new-password',
    confirmPassword: 'new-password'
  }), {})

  const errors = validatePasswordChange({
    currentPassword: '',
    newPassword: 'short',
    confirmPassword: 'different'
  })
  assert.ok(errors.currentPassword)
  assert.ok(errors.newPassword)
  assert.ok(errors.confirmPassword)
})

test('новый пароль должен отличаться от текущего', () => {
  const errors = validatePasswordChange({
    currentPassword: 'same-password',
    newPassword: 'same-password',
    confirmPassword: 'same-password'
  })
  assert.ok(errors.newPassword)
})

test('сервер меняет пароль только пользователя из подписанной сессии', () => {
  const action = readFileSync('app/profile/actions.ts', 'utf8')
  const form = readFileSync('app/profile/ChangePasswordForm.tsx', 'utf8')
  const page = readFileSync('app/profile/page.tsx', 'utf8')

  assert.match(action, /getSessionFromCookies\(\)/)
  assert.match(action, /verifyCredentials\(session\.login, input\.currentPassword\)/)
  assert.match(action, /verified\.userId !== session\.userId/)
  assert.match(action, /setUserPassword\(session\.login, input\.newPassword\)/)
  assert.doesNotMatch(form, /name=["']login["']/)
  assert.match(form, /autoComplete="current-password"/)
  assert.match(form, /autoComplete="new-password"/)
  assert.match(form, /role="dialog"/)
  assert.match(form, /Смена пароля/)
  assert.match(page, /<ChangePasswordForm login=\{session\.login\} \/>/)
  assert.match(page, />Логин<\/div>/)
  assert.doesNotMatch(page, /Профиль и учётные данные хранятся в AppUser/)
})
