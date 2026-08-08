import { createHmac, timingSafeEqual } from 'node:crypto'

export type MaxContactPayload = {
  phone: string
  authDate?: string
  hash?: string
}

export type MaxKnownPlatform = 'android' | 'ios' | 'desktop' | 'web'
type MaxNativePlatform = Exclude<MaxKnownPlatform, 'web'>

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
  | 'missing_auth_date'
  | 'invalid_auth_date'
  | 'hash_mismatch'

export type MaxContactMode =
  | 'contact_verified_hmac'
  | 'contact_native_phone_fallback'

export type MaxLoginContactVerification =
  | { success: true; userId: number; phone: string; mode: 'contact_verified_hmac' }
  | {
      success: true
      userId: number
      phone: string
      mode: 'contact_native_phone_fallback'
      platform: MaxNativePlatform
      platformSource: 'signed_init_data' | 'client_compatibility'
    }
  | { success: false; stage: 'launch'; reason: MaxInitDataFailureReason }
  | {
      success: false
      stage: 'contact'
      reason: MaxContactFailureReason | 'contact_web_signature_required' | 'contact_partial_signature'
    }

export type MaxInitDataVerification =
  | { success: true; userId: number; signedPlatform: MaxKnownPlatform | null }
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

function normalizeMaxPlatform(value: unknown): MaxKnownPlatform | null {
  const platform = String(value ?? '').trim().toLowerCase()
  return platform === 'android' || platform === 'ios' || platform === 'desktop' || platform === 'web'
    ? platform
    : null
}

function isNativePlatform(platform: MaxKnownPlatform | null): platform is MaxNativePlatform {
  return platform === 'android' || platform === 'ios' || platform === 'desktop'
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
      ? {
          success: true,
          userId,
          // MAX currently documents window.WebApp.platform outside WebAppData.
          // A platform key found here is trustworthy only because it participated in the initData HMAC.
          signedPlatform: normalizeMaxPlatform(params.get('platform'))
        }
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
  botToken: string
): MaxContactVerification {
  const phone = normalizeRussianPhone(contact.phone)
  if (!phone) return { success: false, reason: 'invalid_phone' }
  if (!contact.authDate) return { success: false, reason: 'missing_auth_date' }
  const authDate = Number(contact.authDate)
  if (!/^\d+$/.test(contact.authDate) || !Number.isSafeInteger(authDate) || authDate <= 0) {
    return { success: false, reason: 'invalid_auth_date' }
  }
  const checkString = `authDate=${contact.authDate}\nphone=${phone}\nuserId=${userId}`
  const expectedHash = createHmac('sha256', botToken).update(checkString).digest('hex')
  return equalHex(expectedHash, contact.hash ?? '')
    ? { success: true, phone }
    : { success: false, reason: 'hash_mismatch' }
}

export function verifyMaxContact(
  contact: MaxContactPayload,
  userId: number,
  botToken: string
): string | null {
  const result = inspectMaxContact(contact, userId, botToken)
  return result.success ? result.phone : null
}

export function inspectMaxLoginContact(input: {
  initData: string
  contact: MaxContactPayload
  botToken: string
  clientPlatform?: string
  nowSeconds?: number
}): MaxLoginContactVerification {
  const launch = inspectMaxInitData(input.initData, input.botToken, input.nowSeconds)
  if (!launch.success) return { success: false, stage: 'launch', reason: launch.reason }

  const hasAuthDate = Boolean(input.contact.authDate)
  const hasHash = Boolean(input.contact.hash)
  if (hasAuthDate !== hasHash) {
    return { success: false, stage: 'contact', reason: 'contact_partial_signature' }
  }

  if (hasAuthDate && hasHash) {
    const contact = inspectMaxContact(input.contact, launch.userId, input.botToken)
    return contact.success
      ? {
          success: true,
          userId: launch.userId,
          phone: contact.phone,
          mode: 'contact_verified_hmac'
        }
      : { success: false, stage: 'contact', reason: contact.reason }
  }

  const phone = normalizeRussianPhone(input.contact.phone)
  if (!phone) return { success: false, stage: 'contact', reason: 'invalid_phone' }

  if (launch.signedPlatform) {
    return isNativePlatform(launch.signedPlatform)
      ? {
          success: true,
          userId: launch.userId,
          phone,
          mode: 'contact_native_phone_fallback',
          platform: launch.signedPlatform,
          platformSource: 'signed_init_data'
        }
      : { success: false, stage: 'contact', reason: 'contact_web_signature_required' }
  }

  // The documented MAX platform value is outside signed WebAppData. It is only a
  // compatibility signal here; the proof of launch and user identity is the initData HMAC above.
  const clientPlatform = normalizeMaxPlatform(input.clientPlatform)
  return isNativePlatform(clientPlatform)
    ? {
        success: true,
        userId: launch.userId,
        phone,
        mode: 'contact_native_phone_fallback',
        platform: clientPlatform,
        platformSource: 'client_compatibility'
      }
    : { success: false, stage: 'contact', reason: 'contact_web_signature_required' }
}
