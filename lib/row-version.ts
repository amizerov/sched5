export const ROW_VERSION_CONFLICT = 'ROW_VERSION_CONFLICT'
export const ROW_VERSION_REQUIRED = 'ROW_VERSION_REQUIRED'

const ROW_VERSION_HEX_PATTERN = /^[0-9a-f]{16}$/i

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
