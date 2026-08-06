import { createHmac, timingSafeEqual } from 'node:crypto'

export type MaxContactPayload = {
  phone: string
  authDate: string
  hash: string
}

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

function recentTimestamp(value: string, nowSeconds: number): boolean {
  let timestamp = Number(value)
  if (!Number.isFinite(timestamp)) return false
  if (timestamp > 1_000_000_000_000) timestamp /= 1000
  return timestamp <= nowSeconds + 300 && timestamp >= nowSeconds - 3600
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

export function verifyMaxInitData(
  initData: string,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): { userId: number } | null {
  const params = parseUniqueParams(initData)
  const originalHash = params?.get('hash')
  const authDate = params?.get('auth_date')
  const rawUser = params?.get('user')
  if (!params || !originalHash || !authDate || !rawUser || !recentTimestamp(authDate, nowSeconds)) return null

  params.delete('hash')
  const checkString = Array.from(params.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n')
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest()
  const expectedHash = createHmac('sha256', secretKey).update(checkString).digest('hex')
  if (!equalHex(expectedHash, originalHash)) return null

  try {
    const user: unknown = JSON.parse(rawUser)
    if (!user || typeof user !== 'object' || !('id' in user)) return null
    const userId = Number((user as { id: unknown }).id)
    return Number.isSafeInteger(userId) && userId > 0 ? { userId } : null
  } catch {
    return null
  }
}

export function verifyMaxContact(
  contact: MaxContactPayload,
  userId: number,
  botToken: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): string | null {
  const phone = normalizeRussianPhone(contact.phone)
  if (!phone || !recentTimestamp(contact.authDate, nowSeconds)) return null
  const checkString = `authDate=${contact.authDate}\nphone=${phone}\nuserId=${userId}`
  const expectedHash = createHmac('sha256', botToken).update(checkString).digest('hex')
  return equalHex(expectedHash, contact.hash) ? phone : null
}
