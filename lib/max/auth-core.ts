import { createHmac, timingSafeEqual } from 'node:crypto'

export type MaxContactPayload = {
  phone: string
  authDate: string
  hash: string
}

export type MaxInitDataFailureReason =
  | 'empty_init_data'
  | 'malformed_params'
  | 'missing_hash'
  | 'missing_auth_date'
  | 'auth_date_out_of_range'
  | 'missing_user'
  | 'hash_mismatch'
  | 'invalid_user_json'
  | 'invalid_user_id'

export type MaxContactFailureReason =
  | 'invalid_phone'
  | 'auth_date_out_of_range'
  | 'hash_mismatch'

export type MaxInitDataVerification =
  | { success: true; userId: number }
  | { success: false; reason: MaxInitDataFailureReason }

export type MaxContactVerification =
  | { success: true; phone: string }
  | { success: false; reason: MaxContactFailureReason }

function equalHex(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false
  return timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'))
}

function parseUniqueParams(value: string): Map<string, string> | null {
  const result = new Map<string, string>()
  try {
    for (const rawPart of value.split('&')) {
      const separator = rawPart.indexOf('=')
      if (separator <= 0) return null
      const key = rawPart.slice(0, separator)
      if (result.has(key)) return null
      result.set(key, decodeURIComponent(rawPart.slice(separator + 1)))
    }
  } catch {
    return null
  }
  return result
}

function unixTimestamp(value: string): number | null {
  let timestamp = Number(value)
  if (!Number.isFinite(timestamp) || timestamp <= 0) return null
  if (timestamp > 1_000_000_000_000) timestamp /= 1000
  return timestamp
}

function validLaunchTimestamp(value: string, nowSeconds: number): boolean {
  const timestamp = unixTimestamp(value)
  return timestamp !== null && timestamp <= nowSeconds + 300
}

function recentContactTimestamp(value: string, nowSeconds: number): boolean {
  const timestamp = unixTimestamp(value)
  return timestamp !== null && timestamp <= nowSeconds + 300 && timestamp >= nowSeconds - 3600
}

export function normalizeRussianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  const normalized = digits.length === 10
    ? `7${digits}`
    : digits.length === 11 && digits.startsWith('8')
      ? `7${digits.slice(1)}`
      : digits
  return /^7\d{10}$/.test(normalized) ? normalized : null
}

export function inspectMaxInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): MaxInitDataVerification {
  if (!initData) return { success: false, reason: 'empty_init_data' }
  const params = parseUniqueParams(initData)
  if (!params) return { success: false, reason: 'malformed_params' }
  const originalHash = params?.get('hash')
  const authDate = params?.get('auth_date')
  const rawUser = params?.get('user')
  if (!originalHash) return { success: false, reason: 'missing_hash' }
  if (!authDate) return { success: false, reason: 'missing_auth_date' }
  if (!validLaunchTimestamp(authDate, nowSeconds)) return { success: false, reason: 'auth_date_out_of_range' }
  if (!rawUser) return { success: false, reason: 'missing_user' }

  params.delete('hash')
  const checkString = Array.from(params.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const expectedHash = createHmac('sha256', secretKey).update(checkString).digest('hex')
  if (!equalHex(expectedHash, originalHash)) return { success: false, reason: 'hash_mismatch' }

  try {
    const user: unknown = JSON.parse(rawUser)
    if (!user || typeof user !== 'object' || !('id' in user)) {
      return { success: false, reason: 'invalid_user_id' }
    }
    const userId = Number((user as { id: unknown }).id)
    return Number.isSafeInteger(userId) && userId > 0
      ? { success: true, userId }
      : { success: false, reason: 'invalid_user_id' }
  } catch {
    return { success: false, reason: 'invalid_user_json' }
  }
}

export function verifyMaxInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): { userId: number } | null {
  const result = inspectMaxInitData(initData, botToken, nowSeconds)
  return result.success ? { userId: result.userId } : null
}

export function inspectMaxContact(
  contact: MaxContactPayload,
  userId: number,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): MaxContactVerification {
  const phone = normalizeRussianPhone(contact.phone)
  if (!phone) return { success: false, reason: 'invalid_phone' }
  if (!recentContactTimestamp(contact.authDate, nowSeconds)) {
    return { success: false, reason: 'auth_date_out_of_range' }
  }
  const checkString = `authDate=${contact.authDate}\nphone=${phone}\nuserId=${userId}`
  const expectedHash = createHmac('sha256', botToken).update(checkString).digest('hex')
  return equalHex(expectedHash, contact.hash)
    ? { success: true, phone }
    : { success: false, reason: 'hash_mismatch' }
}

export function verifyMaxContact(
  contact: MaxContactPayload,
  userId: number,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string | null {
  const result = inspectMaxContact(contact, userId, botToken, nowSeconds)
  return result.success ? result.phone : null
}
