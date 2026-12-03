import { getMsuSchedDbPool, sql } from '@/lib/db'
import { hashPassword } from '@/lib/auth/password'
import { authorizeAdminUserCreation, type AssignableRole } from '@/lib/auth/user-creation'
import { USER_SCOPE_TYPES, type UserScopeType } from '@/lib/auth/user-creation-core'

export type UserFacultyOption = {
  id: number
  name: string
  shortName: string
}

export type UserRoleAssignment = {
  roleCode: string
  roleName: string
  scopeType: UserScopeType
  scopeId: number | null
}

export type AdminUserRecord = {
  id: number
  login: string
  displayName: string
  email: string
  phone: string
  facultyId: number | null
  facultyName: string
  isActive: boolean
  isProtectedAdmin: boolean
  createdAt: string
  updatedAt: string
  assignments: UserRoleAssignment[]
}

export type UserAdministrationData = {
  users: AdminUserRecord[]
  roles: AssignableRole[]
  faculties: UserFacultyOption[]
}

export type SaveAdminUserInput = {
  id: number | null
  login: string
  displayName: string
  email: string
  phone: string
  password: string
  roleCode: string
  scopeType: UserScopeType
  scopeId: number | null
  facultyId: number | null
}

type AdminUserRow = {
  id: number
  login: string
  display_name: string | null
  fio: string | null
  email: string | null
  phone: string | null
  faculty_id: number | null
  faculty_name: string | null
  is_active: boolean | number
  created_at: Date
  updated_at: Date
}

type AssignmentRow = {
  user_id: number
  role_code: string
  role_name: string
  scope_type: UserScopeType
  scope_id: number | null
}

function positiveInteger(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

function cleanText(value: unknown): string {
  return String(value ?? '').trim()
}

function serializeDate(value: Date | string | null | undefined): string {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

async function loadAdministrationData(): Promise<UserAdministrationData> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request().query<AdminUserRow & AssignmentRow & {
    code: string
    name: string
    description: string | null
    nfirm: number
    short_name: string | null
  }>(`
    SELECT
      app_user.id,
      app_user.login,
      app_user.display_name,
      app_user.fio,
      app_user.email,
      app_user.phone,
      app_user.faculty_id,
      faculty.[Name] AS faculty_name,
      app_user.is_active,
      app_user.created_at,
      app_user.updated_at
    FROM dbo.AppUser AS app_user
    LEFT JOIN dbo.Facultet AS faculty
      ON faculty.NFirm = app_user.faculty_id
    ORDER BY app_user.login;

    SELECT
      assignment.user_id,
      role_row.code AS role_code,
      role_row.name AS role_name,
      assignment.scope_type,
      assignment.scope_id
    FROM dbo.UserRoleScope AS assignment
    INNER JOIN dbo.[Role] AS role_row
      ON role_row.id = assignment.role_id
    ORDER BY assignment.user_id, role_row.name, assignment.scope_type, assignment.scope_id;

    SELECT code, name, description
    FROM dbo.[Role]
    WHERE is_active = 1
    ORDER BY
      CASE code
        WHEN N'faculty_dispatcher' THEN 1
        WHEN N'schedule_publisher' THEN 2
        WHEN N'room_manager' THEN 3
        WHEN N'auditor' THEN 4
        WHEN N'teacher' THEN 5
        WHEN N'system_admin' THEN 6
        ELSE 7
      END,
      name;

    SELECT
      faculty.NFirm AS nfirm,
      MAX(CONVERT(nvarchar(255), faculty.[Name])) AS name,
      MAX(CONVERT(nvarchar(255), faculty.ShortName)) AS short_name
    FROM dbo.Facultet AS faculty
    WHERE faculty.NFirm IS NOT NULL
    GROUP BY faculty.NFirm
    ORDER BY name;
  `)

  const userRows = (result.recordsets?.[0] ?? []) as unknown as AdminUserRow[]
  const assignmentRows = (result.recordsets?.[1] ?? []) as unknown as AssignmentRow[]
  const roleRows = (result.recordsets?.[2] ?? []) as unknown as Array<{ code: string; name: string; description: string | null }>
  const facultyRows = (result.recordsets?.[3] ?? []) as unknown as Array<{ nfirm: number; name: string; short_name: string | null }>
  const assignmentsByUser = new Map<number, UserRoleAssignment[]>()

  for (const row of assignmentRows) {
    const assignments = assignmentsByUser.get(Number(row.user_id)) ?? []
    assignments.push({
      roleCode: row.role_code,
      roleName: row.role_name,
      scopeType: row.scope_type,
      scopeId: row.scope_id == null ? null : Number(row.scope_id)
    })
    assignmentsByUser.set(Number(row.user_id), assignments)
  }

  return {
    users: userRows.map((row) => ({
      id: Number(row.id),
      login: row.login,
      displayName: cleanText(row.display_name || row.fio || row.login),
      email: cleanText(row.email),
      phone: cleanText(row.phone),
      facultyId: row.faculty_id == null ? null : Number(row.faculty_id),
      facultyName: cleanText(row.faculty_name),
      isActive: Boolean(row.is_active),
      isProtectedAdmin: row.login.trim().toLowerCase() === 'admin',
      createdAt: serializeDate(row.created_at),
      updatedAt: serializeDate(row.updated_at),
      assignments: assignmentsByUser.get(Number(row.id)) ?? []
    })),
    roles: roleRows.map((row) => ({
      code: row.code,
      name: row.name,
      description: row.description
    })),
    faculties: facultyRows.map((row) => ({
      id: Number(row.nfirm),
      name: cleanText(row.name),
      shortName: cleanText(row.short_name)
    }))
  }
}

export async function getUserAdministrationData(): Promise<UserAdministrationData> {
  await authorizeAdminUserCreation()
  return loadAdministrationData()
}

export async function saveAdminUser(input: SaveAdminUserInput): Promise<UserAdministrationData> {
  const actor = await authorizeAdminUserCreation()
  const id = input.id == null ? null : positiveInteger(input.id)
  const login = cleanText(input.login)
  const displayName = cleanText(input.displayName)
  const email = cleanText(input.email)
  const phone = cleanText(input.phone)
  const password = String(input.password ?? '')
  const roleCode = cleanText(input.roleCode)
  const scopeType = input.scopeType
  const facultyId = input.facultyId == null ? null : positiveInteger(input.facultyId)
  const scopeId = scopeType === 'university'
    ? null
    : scopeType === 'faculty'
      ? facultyId
      : positiveInteger(input.scopeId)

  if (input.id != null && id == null) throw new Error('Некорректный идентификатор пользователя.')
  if (!login || login.length > 255 || /\s/.test(login)) throw new Error('Укажите логин без пробелов длиной не более 255 символов.')
  if (!displayName || displayName.length > 255) throw new Error('Укажите имя пользователя длиной не более 255 символов.')
  if (email.length > 320 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error('Укажите корректный email.')
  if (phone.length > 32) throw new Error('Телефон не должен быть длиннее 32 символов.')
  if (!roleCode || roleCode.length > 80) throw new Error('Выберите роль.')
  if (!USER_SCOPE_TYPES.includes(scopeType)) throw new Error('Выберите область доступа.')
  if (scopeType !== 'university' && scopeId == null) throw new Error('Укажите идентификатор области доступа.')
  if (scopeType === 'faculty' && facultyId == null) throw new Error('Выберите факультет.')
  if (id == null && (password.length < 8 || password.length > 128)) throw new Error('Временный пароль должен содержать от 8 до 128 символов.')

  const pool = await getMsuSchedDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

  try {
    const roleResult = await new sql.Request(transaction)
      .input('role_code', sql.NVarChar(80), roleCode)
      .query<{ id: number }>(`
        SELECT TOP (1) id
        FROM dbo.[Role]
        WHERE code = @role_code
          AND is_active = 1;
      `)
    const roleId = positiveInteger(roleResult.recordset?.[0]?.id)
    if (roleId == null) throw new Error('Выбранная роль не найдена или отключена.')

    if (facultyId != null) {
      const facultyResult = await new sql.Request(transaction)
        .input('faculty_id', sql.Int, facultyId)
        .query(`SELECT TOP (1) NFirm FROM dbo.Facultet WHERE NFirm = @faculty_id;`)
      if (!facultyResult.recordset?.[0]) throw new Error('Выбранный факультет не найден.')
    }

    let userId = id
    if (userId == null) {
      const passwordHash = await hashPassword(password)
      const inserted = await new sql.Request(transaction)
        .input('login', sql.NVarChar(255), login)
        .input('password_hash', sql.NVarChar(255), passwordHash)
        .input('display_name', sql.NVarChar(255), displayName)
        .input('email', sql.NVarChar(320), email || null)
        .input('phone', sql.NVarChar(32), phone || null)
        .input('faculty_id', sql.Int, facultyId)
        .query<{ id: number }>(`
          INSERT INTO dbo.AppUser
          (
            login, password_hash, display_name, fio, email, phone,
            faculty_id, is_active, legacy_source
          )
          OUTPUT INSERTED.id
          VALUES
          (
            @login, @password_hash, @display_name, @display_name, @email, @phone,
            @faculty_id, 1, N'manual'
          );
        `)
      userId = positiveInteger(inserted.recordset?.[0]?.id)
      if (userId == null) throw new Error('Не удалось получить ID созданного пользователя.')
      await new sql.Request(transaction)
        .input('user_id', sql.BigInt, userId)
        .query(`
          UPDATE dbo.AppUser
          SET external_subject = N'local:' + CONVERT(nvarchar(30), @user_id),
              updated_at = SYSUTCDATETIME()
          WHERE id = @user_id;
        `)
    } else {
      const currentResult = await new sql.Request(transaction)
        .input('user_id', sql.BigInt, userId)
        .query<{ login: string }>(`
          SELECT TOP (1) login
          FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK)
          WHERE id = @user_id;
        `)
      const current = currentResult.recordset?.[0]
      if (!current) throw new Error('Пользователь не найден.')
      if (current.login.trim().toLowerCase() === 'admin') {
        throw new Error('Учётную запись admin нельзя изменять в этом модуле.')
      }

      await new sql.Request(transaction)
        .input('user_id', sql.BigInt, userId)
        .input('login', sql.NVarChar(255), login)
        .input('display_name', sql.NVarChar(255), displayName)
        .input('email', sql.NVarChar(320), email || null)
        .input('phone', sql.NVarChar(32), phone || null)
        .input('faculty_id', sql.Int, facultyId)
        .query(`
          UPDATE dbo.AppUser
          SET login = @login,
              display_name = @display_name,
              fio = @display_name,
              email = @email,
              phone = @phone,
              faculty_id = @faculty_id,
              updated_at = SYSUTCDATETIME()
          WHERE id = @user_id;
        `)

      await new sql.Request(transaction)
        .input('user_id', sql.BigInt, userId)
        .query(`DELETE FROM dbo.UserRoleScope WHERE user_id = @user_id;`)
    }

    await new sql.Request(transaction)
      .input('user_id', sql.BigInt, userId)
      .input('role_id', sql.Int, roleId)
      .input('scope_type', sql.NVarChar(30), scopeType)
      .input('scope_id', sql.Int, scopeId)
      .input('granted_by', sql.BigInt, actor.appUserId)
      .query(`
        INSERT INTO dbo.UserRoleScope
          (user_id, role_id, scope_type, scope_id, granted_by)
        VALUES
          (@user_id, @role_id, @scope_type, @scope_id, @granted_by);
      `)

    await transaction.commit()
    return loadAdministrationData()
  } catch (error) {
    try { await transaction.rollback() } catch { /* SQL Server мог уже завершить транзакцию. */ }
    const number = typeof error === 'object' && error !== null && 'number' in error ? Number(error.number) : null
    if (number === 2601 || number === 2627) throw new Error('Пользователь с таким логином уже существует.')
    throw error
  }
}

async function requireEditableUser(transaction: InstanceType<typeof sql.Transaction>, userId: number) {
  const result = await new sql.Request(transaction)
    .input('user_id', sql.BigInt, userId)
    .query<{ login: string }>(`
      SELECT TOP (1) login
      FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @user_id;
    `)
  const row = result.recordset?.[0]
  if (!row) throw new Error('Пользователь не найден.')
  if (row.login.trim().toLowerCase() === 'admin') throw new Error('Учётную запись admin нельзя блокировать или удалять.')
  return row
}

export async function setAdminUserActive(userIdValue: number, isActive: boolean): Promise<UserAdministrationData> {
  await authorizeAdminUserCreation()
  const userId = positiveInteger(userIdValue)
  if (userId == null) throw new Error('Некорректный идентификатор пользователя.')
  const pool = await getMsuSchedDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    await requireEditableUser(transaction, userId)
    await new sql.Request(transaction)
      .input('user_id', sql.BigInt, userId)
      .input('is_active', sql.Bit, isActive)
      .query(`
        UPDATE dbo.AppUser
        SET is_active = @is_active,
            updated_at = SYSUTCDATETIME()
        WHERE id = @user_id;

        IF @is_active = 0
          UPDATE dbo.AuthSession
          SET revoked_at = COALESCE(revoked_at, SYSUTCDATETIME())
          WHERE user_id = @user_id;
      `)
    await transaction.commit()
    return loadAdministrationData()
  } catch (error) {
    try { await transaction.rollback() } catch { /* noop */ }
    throw error
  }
}

export async function resetAdminUserPassword(userIdValue: number, password: string): Promise<UserAdministrationData> {
  await authorizeAdminUserCreation()
  const userId = positiveInteger(userIdValue)
  if (userId == null) throw new Error('Некорректный идентификатор пользователя.')
  if (password.length < 8 || password.length > 128) throw new Error('Новый пароль должен содержать от 8 до 128 символов.')
  const passwordHash = await hashPassword(password)
  const pool = await getMsuSchedDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    await requireEditableUser(transaction, userId)
    await new sql.Request(transaction)
      .input('user_id', sql.BigInt, userId)
      .input('password_hash', sql.NVarChar(255), passwordHash)
      .query(`
        UPDATE dbo.AppUser
        SET password_hash = @password_hash,
            updated_at = SYSUTCDATETIME()
        WHERE id = @user_id;

        UPDATE dbo.AuthSession
        SET revoked_at = COALESCE(revoked_at, SYSUTCDATETIME())
        WHERE user_id = @user_id;
      `)
    await transaction.commit()
    return loadAdministrationData()
  } catch (error) {
    try { await transaction.rollback() } catch { /* noop */ }
    throw error
  }
}

export async function deleteAdminUser(userIdValue: number): Promise<UserAdministrationData> {
  await authorizeAdminUserCreation()
  const userId = positiveInteger(userIdValue)
  if (userId == null) throw new Error('Некорректный идентификатор пользователя.')
  const pool = await getMsuSchedDbPool()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    await requireEditableUser(transaction, userId)
    await new sql.Request(transaction)
      .input('user_id', sql.BigInt, userId)
      .query(`
        UPDATE dbo.UserRoleScope
        SET granted_by = NULL
        WHERE granted_by = @user_id;

        DELETE FROM dbo.AuthSession WHERE user_id = @user_id;
        DELETE FROM dbo.UserRoleScope WHERE user_id = @user_id;
        DELETE FROM dbo.AppUser WHERE id = @user_id;
      `)
    await transaction.commit()
    return loadAdministrationData()
  } catch (error) {
    try { await transaction.rollback() } catch { /* noop */ }
    throw error
  }
}
