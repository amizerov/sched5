import type { AudienceType } from './audienceTypes'

export function resolveAudienceWriteIdentity(args: {
  requestedType: AudienceType
  existingIdentity?: {
    code: string | null
    sourceSystem: string | null
    externalId: string | null
  } | null
  canonicalNewStudGroupId?: number | null
  automatedCreateIdentity?: {
    code: string | null
    sourceSystem: string
    externalId: string | null
  } | null
}): {
  type: AudienceType
  code: string | null
  sourceSystem: string | null
  externalId: string | null
} {
  if (args.existingIdentity) {
    return {
      type: args.requestedType,
      code: args.existingIdentity.code,
      sourceSystem: args.existingIdentity.sourceSystem,
      externalId: args.existingIdentity.externalId
    }
  }

  if (args.automatedCreateIdentity) {
    return {
      type: args.requestedType,
      code: args.automatedCreateIdentity.code,
      sourceSystem: args.automatedCreateIdentity.sourceSystem,
      externalId: args.automatedCreateIdentity.externalId
    }
  }

  const canonicalGroupId = Number(args.canonicalNewStudGroupId)
  if (Number.isInteger(canonicalGroupId) && canonicalGroupId > 0) {
    return {
      type: args.requestedType,
      code: `group:${canonicalGroupId}`,
      sourceSystem: 'newstud',
      externalId: String(canonicalGroupId)
    }
  }

  return {
    type: args.requestedType,
    code: null,
    sourceSystem: 'manual',
    externalId: null
  }
}

export function isSqlUniqueConstraintError(error: unknown): boolean {
  const queue: unknown[] = [error]
  const visited = new Set<unknown>()

  while (queue.length > 0) {
    const current = queue.shift()
    if (current == null || visited.has(current)) continue
    visited.add(current)
    if (typeof current !== 'object') continue

    const candidate = current as Record<string, unknown>
    const number = Number(candidate.number)
    if (number === 2601 || number === 2627) return true

    queue.push(candidate.originalError, candidate.cause, candidate.info)
    if (Array.isArray(candidate.precedingErrors)) queue.push(...candidate.precedingErrors)
  }

  return false
}

export function resolveAudienceMembershipType(args: {
  defaultMembershipType: string
  includedThroughGroup: boolean
  includedIndividually: boolean
  sourceGroupMembershipProvided: boolean
}): string {
  if (args.includedThroughGroup && args.includedIndividually) return 'group_and_individual'
  if (args.includedThroughGroup) return 'source_group'
  if (args.includedIndividually) return 'manual'
  return args.sourceGroupMembershipProvided ? 'manual' : args.defaultMembershipType
}
