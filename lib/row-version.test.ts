import assert from 'node:assert/strict'
import test from 'node:test'
// @ts-ignore Node's type-stripping test runner requires explicit TypeScript extensions.
import {
  parseRowVersionFailure,
  requireExpectedRowVersion,
  ROW_VERSION_REQUIRED,
  rowVersionToHex
} from './row-version.ts'

test('rowVersionToHex serializes an eight-byte SQL Server rowversion buffer', () => {
  assert.equal(rowVersionToHex(Buffer.from('00000000000000af', 'hex')), '00000000000000AF')
})

test('rowVersionToHex normalizes a token received from the client', () => {
  assert.equal(rowVersionToHex('0x00000000000000af'), '00000000000000AF')
})

test('rowVersionToHex rejects malformed and incorrectly sized values', () => {
  assert.equal(rowVersionToHex('1234'), null)
  assert.equal(rowVersionToHex(Buffer.from('0001', 'hex')), null)
})

test('requireExpectedRowVersion converts a valid token back to the binary SQL parameter', () => {
  assert.deepEqual(
    requireExpectedRowVersion('00000000000000AF', 'Series'),
    Buffer.from('00000000000000af', 'hex')
  )
})

test('requireExpectedRowVersion does not permit saving without a token', () => {
  assert.throws(
    () => requireExpectedRowVersion(null, 'Series'),
    new RegExp(`${ROW_VERSION_REQUIRED}:Series`)
  )
})

test('parseRowVersionFailure extracts a structured conflict from a database error', () => {
  assert.deepEqual(
    parseRowVersionFailure(
      new Error('RequestError: ROW_VERSION_CONFLICT:ScheduleCollection')
    ),
    {
      code: 'ROW_VERSION_CONFLICT',
      entity: 'ScheduleCollection'
    }
  )
})

test('parseRowVersionFailure ignores unrelated errors', () => {
  assert.equal(parseRowVersionFailure(new Error('Connection timeout')), null)
})
