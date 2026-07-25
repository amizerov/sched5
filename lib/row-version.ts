export const ROW_VERSION_CONFLICT = 'ROW_VERSION_CONFLICT'
export const ROW_VERSION_REQUIRED = 'ROW_VERSION_REQUIRED'

const ROW_VERSION_HEX_PATTERN = /^[0-9a-f]{16}$/i
const ROW_VERSION_ERROR_PATTERN = /\b(ROW_VERSION_CONFLICT|ROW_VERSION_REQUIRED):([A-Za-z][A-Za-z0-9]*)\b/

export type RowVersionErrorCode =
  | typeof ROW_VERSION_CONFLICT
  | typeof ROW_VERSION_REQUIRED

export interface RowVersionFailure {
  code: RowVersionErrorCode
  entity: string
}

export function rowVersionToHex(value: unknown): string | null {
  if (typeof value === 'string') {
    const normalized = value.trim().replace(/^0x/i, '')
    return ROW_VERSION_HEX_PATTERN.test(normalized) ? normalized.toUpperCase() : null
  }

  if (Buffer.isBuffer(value)) {
    return value.length === 8 ? value.toString('hex').toUpperCase() : null
  }

  if (value instanceof Uint8Array) {
    return value.byteLength === 8 ? Buffer.from(value).toString('hex').toUpperCase() : null
  }

  return null
}

export function requireExpectedRowVersion(value: unknown, entity: string): Buffer {
  const hex = rowVersionToHex(value)
  if (!hex) {
    throw new Error(`${ROW_VERSION_REQUIRED}:${entity}`)
  }
  return Buffer.from(hex, 'hex')
}

export function throwRowVersionConflict(entity: string): never {
  throw new Error(`${ROW_VERSION_CONFLICT}:${entity}`)
}

export function parseRowVersionFailure(value: unknown): RowVersionFailure | null {
  const message = value instanceof Error ? value.message : String(value ?? '')
  const match = message.match(ROW_VERSION_ERROR_PATTERN)
  if (!match) return null

  return {
    code: match[1] as RowVersionErrorCode,
    entity: match[2]
  }
}
