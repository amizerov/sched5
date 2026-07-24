import assert from 'node:assert/strict'
import test from 'node:test'

import { hashPassword, verifyPassword } from './auth/password'

test('PBKDF2 password hash verifies the original password only', async () => {
  const encoded = await hashPassword('123')

  assert.match(encoded, /^pbkdf2_sha512\$210000\$/)
  assert.equal(await verifyPassword('123', encoded), true)
  assert.equal(await verifyPassword('321', encoded), false)
  assert.doesNotMatch(encoded, /\$123(?:\$|$)/)
})

test('invalid and unsupported password hashes fail closed', async () => {
  assert.equal(await verifyPassword('123', ''), false)
  assert.equal(await verifyPassword('123', 'plain$123'), false)
  assert.equal(await verifyPassword('123', '$2y$13$legacy-bcrypt-hash'), false)
})

test('bootstrap hash in the migration represents password 123', async () => {
  const bootstrapHash =
    'pbkdf2_sha512$210000$RGbiZ4yytBFOdbhnjkPMjQ==$FuuiQEz1q9XrfB39W8u88EyWTcCGXoYM6okBE4NgOZ8dQ4kGxBnBOfCEONvz0QA/HQUG1lUC44VxJYwo+lbflQ=='

  assert.equal(await verifyPassword('123', bootstrapHash), true)
  assert.equal(await verifyPassword('admin', bootstrapHash), false)
})
