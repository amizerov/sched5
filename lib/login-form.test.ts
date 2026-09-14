import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const loginForm = readFileSync('app/(auth)/login/LoginClient.tsx', 'utf8')

test('форма входа называет идентификатор учётной записи логином', () => {
  assert.match(loginForm, /htmlFor="email"[^>]*>[\s\S]*?Логин[\s\S]*?<\/label>/)
  assert.doesNotMatch(loginForm, /htmlFor="email"[^>]*>[\s\S]*?Email[\s\S]*?<\/label>/)
  assert.match(loginForm, /autoComplete="username"/)
})
