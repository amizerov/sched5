import {
  pbkdf2 as pbkdf2Callback,
  randomBytes,
  timingSafeEqual
} from 'node:crypto'
import { promisify } from 'node:util'

const pbkdf2 = promisify(pbkdf2Callback)
const HASH_PREFIX = 'pbkdf2_sha512'
const ITERATIONS = 210_000
const KEY_LENGTH = 64
const DIGEST = 'sha512'

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const derived = await pbkdf2(password, salt, ITERATIONS, KEY_LENGTH, DIGEST)
  return [
    HASH_PREFIX,
    String(ITERATIONS),
    salt.toString('base64'),
    derived.toString('base64')
  ].join('$')
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  const [prefix, iterationsText, saltText, hashText, ...extra] = encodedHash.split('$')
  if (
    prefix !== HASH_PREFIX
    || extra.length > 0
    || !iterationsText
    || !saltText
    || !hashText
  ) {
    return false
  }

  const iterations = Number(iterationsText)
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 1_000_000) {
    return false
  }

  try {
    const salt = Buffer.from(saltText, 'base64')
    const expected = Buffer.from(hashText, 'base64')
    if (salt.length < 16 || expected.length !== KEY_LENGTH) return false

    const actual = await pbkdf2(password, salt, iterations, expected.length, DIGEST)
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}
