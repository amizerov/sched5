export type PermissionCode =
  | 'schedule.view'
  | 'schedule.edit'
  | 'schedule.override'
  | 'schedule.set_working'
  | 'schedule.validate'
  | 'schedule.publish'
  | 'schedule.rollback'
  | 'room.manage'
  | 'building.create'
  | 'room.reserve'
  | 'rules.manage'
  | 'audit.view'
  | 'users.manage'
  | SectionPermissionCode

export const SECTION_PERMISSION_CODES = [
  'section.schedule.view',
  'section.educplans.view',
  'section.groups.view',
  'section.audfond.view',
  'section.reports.view',
  'section.settings.view'
] as const

export type SectionPermissionCode = (typeof SECTION_PERMISSION_CODES)[number]

export type AuthorizationResourceType =
  | 'university'
  | 'faculty'
  | 'timetable'
  | 'series'
  | 'schedule'
  | 'room_pool'

export type AuthorizationResource = {
  type: AuthorizationResourceType
  id?: number | null
}

export type AuthorizationGrant = {
  appUserId: number
  login: string
  roleCode: string
  scopeType: 'university' | 'faculty' | 'timetable' | 'room_pool'
  scopeId: number | null
}

export type AuthorizationResourceContext = {
  resourceType: AuthorizationResourceType
  resourceId: number | null
  facultyId: number | null
  timetableId: number | null
  lifecycleStatus: string | null
}

export function scopeCoversResource(
  grant: AuthorizationGrant,
  resource: AuthorizationResourceContext
): boolean {
  if (grant.scopeType === 'university') return true
  if (grant.scopeType === 'faculty') {
    return grant.scopeId != null && grant.scopeId === resource.facultyId
  }
  if (grant.scopeType === 'timetable') {
    return grant.scopeId != null && grant.scopeId === resource.timetableId
  }
  if (grant.scopeType === 'room_pool') {
    return resource.resourceType === 'room_pool'
      && grant.scopeId != null
      && grant.scopeId === resource.resourceId
  }
  return false
}

export function lifecycleAllowsPermission(
  permission: PermissionCode,
  lifecycleStatus: string | null
): boolean {
  if (lifecycleStatus !== 'archived') return true
  return ![
    'schedule.edit',
    'schedule.override',
    'schedule.set_working',
    'schedule.validate',
    'schedule.publish'
  ].includes(permission)
}

export function findEffectiveGrant(
  permission: PermissionCode,
  resource: AuthorizationResourceContext,
  grants: AuthorizationGrant[]
): AuthorizationGrant | null {
  if (!lifecycleAllowsPermission(permission, resource.lifecycleStatus)) return null
  return grants.find((grant) => scopeCoversResource(grant, resource)) ?? null
}
