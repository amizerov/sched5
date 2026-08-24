import type { CanonicalEducationLevelId } from './education-level-resolution'
import type { SeriesTimeScopeResolution } from './series-time-scope'

export type TimeProfileScope = {
  timetableId: number
  educationLevelId: CanonicalEducationLevelId
  courseNo: number
  educationFormId: number
}

export type TimeProfileRecord = {
  id: number
  timetableId: number
  name: string
  educationLevelId: CanonicalEducationLevelId | null
  courseNo: number | null
  educationFormId: number | null
  defaultBellSchemaId: number | null
  rowVersion: string | null
}

export type TimeProfileResolution =
  | {
      status: 'exact'
      resolutionSource: 'exact'
      profile: TimeProfileRecord
      warnings: []
    }
  | {
      status: 'default'
      resolutionSource: 'timetable_default' | 'timetable_default_without_exact_scope'
      profile: TimeProfileRecord
      warnings: Array<'scope_unresolved'>
    }
  | {
      status: 'unresolved'
      resolutionSource: null
      profile: null
      reason: 'profile_not_found' | 'scope_unresolved_no_default'
      warnings: Array<'scope_unresolved'>
    }
  | {
      status: 'ambiguous'
      resolutionSource: null
      profile: null
      reason: 'multiple_exact_profiles' | 'multiple_default_profiles'
      candidateProfileIds: number[]
      warnings: []
    }
  | {
      status: 'ambiguous_scope'
      resolutionSource: null
      profile: null
      reason: 'ambiguous_scope'
      warnings: []
    }

export function resolveTimeProfileFromCandidates(args:
  | {
      scopeStatus: 'resolved'
      exactProfiles: TimeProfileRecord[]
      defaultProfiles: TimeProfileRecord[]
    }
  | {
      scopeStatus: 'unresolved'
      exactProfiles?: never
      defaultProfiles: TimeProfileRecord[]
    }
  | {
      scopeStatus: 'ambiguous'
      exactProfiles?: never
      defaultProfiles?: never
    }
): TimeProfileResolution {
  if (args.scopeStatus === 'ambiguous') {
    return {
      status: 'ambiguous_scope', resolutionSource: null, profile: null,
      reason: 'ambiguous_scope', warnings: []
    }
  }

  if (args.scopeStatus === 'resolved') {
    if (args.exactProfiles.length > 1) {
      return {
        status: 'ambiguous', resolutionSource: null, profile: null,
        reason: 'multiple_exact_profiles',
        candidateProfileIds: args.exactProfiles.map((profile) => profile.id).sort((a, b) => a - b),
        warnings: []
      }
    }
    if (args.exactProfiles.length === 1) {
      return {
        status: 'exact', resolutionSource: 'exact', profile: args.exactProfiles[0], warnings: []
      }
    }
  }

  if (args.defaultProfiles.length > 1) {
    return {
      status: 'ambiguous', resolutionSource: null, profile: null,
      reason: 'multiple_default_profiles',
      candidateProfileIds: args.defaultProfiles.map((profile) => profile.id).sort((a, b) => a - b),
      warnings: []
    }
  }
  if (args.defaultProfiles.length === 1) {
    return {
      status: 'default',
      resolutionSource: args.scopeStatus === 'resolved'
        ? 'timetable_default'
        : 'timetable_default_without_exact_scope',
      profile: args.defaultProfiles[0],
      warnings: args.scopeStatus === 'resolved' ? [] : ['scope_unresolved']
    }
  }
  return {
    status: 'unresolved', resolutionSource: null, profile: null,
    reason: args.scopeStatus === 'resolved' ? 'profile_not_found' : 'scope_unresolved_no_default',
    warnings: args.scopeStatus === 'resolved' ? [] : ['scope_unresolved']
  }
}

export type BellSchemaSlotResolution = {
  paraNumId: number
  paraNum: number
  startTime: string
  endTime: string
}

export type BellSchemaForDayResolution =
  | {
      status: 'resolved'
      source: 'day_override' | 'profile_default'
      bellSchemaId: number
      bellSchemaName: string
      slots: BellSchemaSlotResolution[]
    }
  | {
      status: 'no_guides'
      source: 'explicit_no_guides'
      bellSchemaId: null
      bellSchemaName: null
      slots: []
    }
  | {
      status: 'unresolved_day'
      source: null
      bellSchemaId: null
      bellSchemaName: null
      slots: []
    }

export type BellSchemaDayEvidence = {
  profileFound: boolean
  hasDayRow: boolean
  dayBellSchemaId: number | null
  defaultBellSchemaId: number | null
  effectiveBellSchemaId: number | null
  effectiveBellSchemaName: string | null
  slots: BellSchemaSlotResolution[]
}

export function resolveBellSchemaForDayFromEvidence(
  evidence: BellSchemaDayEvidence
): BellSchemaForDayResolution {
  if (!evidence.profileFound) {
    return { status: 'unresolved_day', source: null, bellSchemaId: null, bellSchemaName: null, slots: [] }
  }
  if (evidence.hasDayRow && evidence.dayBellSchemaId == null) {
    return { status: 'no_guides', source: 'explicit_no_guides', bellSchemaId: null, bellSchemaName: null, slots: [] }
  }
  if (evidence.effectiveBellSchemaId == null || !evidence.effectiveBellSchemaName) {
    return { status: 'unresolved_day', source: null, bellSchemaId: null, bellSchemaName: null, slots: [] }
  }
  return {
    status: 'resolved',
    source: evidence.hasDayRow ? 'day_override' : 'profile_default',
    bellSchemaId: evidence.effectiveBellSchemaId,
    bellSchemaName: evidence.effectiveBellSchemaName,
    slots: [...evidence.slots].sort((left, right) => left.paraNum - right.paraNum || left.paraNumId - right.paraNumId)
  }
}

export type TimeProfileForSeriesResolution = {
  scopeResolution: SeriesTimeScopeResolution
  profileResolution: TimeProfileResolution
}
