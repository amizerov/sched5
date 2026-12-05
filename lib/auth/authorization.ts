import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { getMsuSchedDbPool, sql } from '@/lib/db'
import { getSessionFromCookies } from '@/lib/auth/session'
import {
  findEffectiveGrant,
  SECTION_PERMISSION_CODES,
  type AuthorizationGrant,
  type AuthorizationResource,
  type AuthorizationResourceContext,
  type PermissionCode,
  type SectionPermissionCode
} from '@/lib/auth/authorization-core'

const APP_QUERY_MARKER = '-- APP_QUERY_START'
let authorizationSql: string | null = null
let actorRolesSql: string | null = null
let actorSectionPermissionsSql: string | null = null

type AuthorizationRow = {
  app_user_id: number
  login: string
  role_code: string
  scope_type: AuthorizationGrant['scopeType']
  scope_id: number | null
  resource_type: AuthorizationResourceContext['resourceType']
  resource_id: number | null
  faculty_id: number | null
  timetable_id: number | null
  lifecycle_status: string | null
}

export class AuthorizationError extends Error {
  readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN' | 'AUTHORIZATION_NOT_INSTALLED'

  constructor(
    code: AuthorizationError['code'],
    message: string
  ) {
    super(message)
    this.name = 'AuthorizationError'
    this.code = code
  }
}

async function loadAuthorizationSql(): Promise<string> {
  const load = async () => {
    const source = await readFile(path.join(process.cwd(), 'sql', 'check_authorization.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) {
      throw new Error(`В sql/check_authorization.sql отсутствует маркер ${APP_QUERY_MARKER}`)
    }
    return source.slice(markerIndex + APP_QUERY_MARKER.length)
  }

  if (process.env.NODE_ENV !== 'production') return load()
  authorizationSql ??= await load()
  return authorizationSql
}

async function loadActorRolesSql(): Promise<string> {
  const load = async () => {
    const source = await readFile(path.join(process.cwd(), 'sql', 'get_current_actor_roles.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) {
      throw new Error(`В sql/get_current_actor_roles.sql отсутствует маркер ${APP_QUERY_MARKER}`)
    }
    return source.slice(markerIndex + APP_QUERY_MARKER.length)
  }

  if (process.env.NODE_ENV !== 'production') return load()
  actorRolesSql ??= await load()
  return actorRolesSql
}

async function loadActorSectionPermissionsSql(): Promise<string> {
  const load = async () => {
    const source = await readFile(path.join(process.cwd(), 'sql', 'get_current_actor_section_permissions.sql'), 'utf8')
    const markerIndex = source.indexOf(APP_QUERY_MARKER)
    if (markerIndex < 0) {
      throw new Error(`В sql/get_current_actor_section_permissions.sql отсутствует маркер ${APP_QUERY_MARKER}`)
    }
    return source.slice(markerIndex + APP_QUERY_MARKER.length)
  }

  if (process.env.NODE_ENV !== 'production') return load()
  actorSectionPermissionsSql ??= await load()
  return actorSectionPermissionsSql
}

function positiveResourceId(resource: AuthorizationResource): number | null {
  if (resource.type === 'university') return null
  const id = Number(resource.id)
  if (!Number.isInteger(id) || id <= 0) {
    throw new AuthorizationError('FORBIDDEN', 'Некорректный ресурс для проверки прав доступа.')
  }
  return id
}

export type AuthorizedActor = {
  sessionUserId: string
  appUserId: number
  login: string
  roleCode: string
  scopeType: AuthorizationGrant['scopeType']
  scopeId: number | null
  resource: AuthorizationResourceContext
}

export type ActorRoleSummary = {
  roleCodes: string[]
  roleNames: string[]
  primaryRoleLabel: string
  canSelectAnyFaculty: boolean
}

async function queryCurrentSectionPermissions(): Promise<SectionPermissionCode[]> {
  const session = await getSessionFromCookies()
  if (!session?.userId || !session.login) {
    throw new AuthorizationError('UNAUTHENTICATED', 'Требуется войти в систему.')
  }

  const pool = await getMsuSchedDbPool()
  const result = await pool
    .request()
    .input('actor_user_id', sql.NVarChar(255), session.userId)
    .input('actor_login', sql.NVarChar(255), session.login)
    .query<{ code: string }>(await loadActorSectionPermissionsSql())

  const allowed = new Set<string>(SECTION_PERMISSION_CODES)
  return [...new Set(
    (result.recordset ?? [])
      .map((row) => row.code)
      .filter((code): code is SectionPermissionCode => allowed.has(code))
  )]
}

export async function getCurrentSectionPermissions(): Promise<SectionPermissionCode[]> {
  try {
    return await queryCurrentSectionPermissions()
  } catch {
    return []
  }
}

export async function authorizeSectionAccess(
  required: SectionPermissionCode | SectionPermissionCode[]
): Promise<void> {
  const granted = await queryCurrentSectionPermissions()
  const accepted = Array.isArray(required) ? required : [required]
  if (!accepted.some((permission) => granted.includes(permission))) {
    throw new AuthorizationError('FORBIDDEN', 'Нет доступа к этому разделу.')
  }
}

export async function getCurrentActorRoleSummary(): Promise<ActorRoleSummary> {
  const session = await getSessionFromCookies()
  const empty: ActorRoleSummary = {
    roleCodes: [],
    roleNames: [],
    primaryRoleLabel: 'Пользователь системы',
    canSelectAnyFaculty: false
  }
  if (!session?.userId || !session.login) return empty

  try {
    const pool = await getMsuSchedDbPool()
    const result = await pool
      .request()
      .input('actor_user_id', sql.NVarChar(255), session.userId)
      .input('actor_login', sql.NVarChar(255), session.login)
      .query<{
        role_code: string
        role_name: string
        scope_type: string
        can_select_any_faculty: boolean | number
      }>(await loadActorRolesSql())

    const rows = result.recordset ?? []
    const roleCodes = [...new Set(rows.map((row) => row.role_code))]
    const roleNames = [...new Set(rows.map((row) => row.role_name))]
    const hasFacultyDispatcherRole = roleCodes.includes('faculty_dispatcher')
    return {
      roleCodes,
      roleNames,
      primaryRoleLabel: roleNames.join(', ') || empty.primaryRoleLabel,
      canSelectAnyFaculty: !hasFacultyDispatcherRole && rows.some((row) => Boolean(row.can_select_any_faculty))
    }
  } catch {
    // Это только подпись интерфейса. Серверные действия всё равно fail-closed
    // проверяются authorize(), поэтому старую эвристику по логину не возвращаем.
    return empty
  }
}

export async function authorize(input: {
  permission: PermissionCode
  resource?: AuthorizationResource
}): Promise<AuthorizedActor> {
  const session = await getSessionFromCookies()
  if (!session?.userId || !session.login) {
    throw new AuthorizationError('UNAUTHENTICATED', 'Требуется войти в систему.')
  }

  const resource = input.resource ?? { type: 'university' as const, id: null }
  const resourceId = positiveResourceId(resource)
  const pool = await getMsuSchedDbPool()

  let rows: AuthorizationRow[]
  try {
    const result = await pool
      .request()
      .input('actor_user_id', sql.NVarChar(255), session.userId)
      .input('actor_login', sql.NVarChar(255), session.login)
      .input('permission_code', sql.NVarChar(100), input.permission)
      .input('resource_type', sql.NVarChar(30), resource.type)
      .input('resource_id', sql.Int, resourceId)
      .query<AuthorizationRow>(await loadAuthorizationSql())
    rows = result.recordset ?? []
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/update_authorization_roles|модель ролей|AppUser|UserRoleScope/i.test(message)) {
      throw new AuthorizationError(
        'AUTHORIZATION_NOT_INSTALLED',
        'Не установлена модель ролей. Выполните sql/update_authorization_roles.sql в базе msu_sched.'
      )
    }
    throw error
  }

  const first = rows[0]
  if (!first) {
    throw new AuthorizationError(
      'FORBIDDEN',
      'Недостаточно прав для этого действия в выбранном расписании.'
    )
  }

  const context: AuthorizationResourceContext = {
    resourceType: first.resource_type,
    resourceId: first.resource_id,
    facultyId: first.faculty_id,
    timetableId: first.timetable_id,
    lifecycleStatus: first.lifecycle_status
  }
  const grants: AuthorizationGrant[] = rows.map((row) => ({
    appUserId: Number(row.app_user_id),
    login: row.login,
    roleCode: row.role_code,
    scopeType: row.scope_type,
    scopeId: row.scope_id == null ? null : Number(row.scope_id)
  }))
  const effectiveGrant = findEffectiveGrant(input.permission, context, grants)

  if (!effectiveGrant) {
    const archived = context.lifecycleStatus === 'archived'
    throw new AuthorizationError(
      'FORBIDDEN',
      archived
        ? 'Архивное расписание доступно только для просмотра.'
        : 'Недостаточно прав для этого действия в выбранном расписании.'
    )
  }

  return {
    sessionUserId: session.userId,
    appUserId: effectiveGrant.appUserId,
    login: effectiveGrant.login,
    roleCode: effectiveGrant.roleCode,
    scopeType: effectiveGrant.scopeType,
    scopeId: effectiveGrant.scopeId,
    resource: context
  }
}
