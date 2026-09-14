import { AuthorizationError, authorize, type AuthorizedActor } from '@/lib/auth/authorization'
import { hashPassword } from '@/lib/auth/password'
import { getMsuSchedDbPool, sql } from '@/lib/db'
import { isUserCreatorLogin, type NewUserInput } from '@/lib/auth/user-creation-core'

export type AssignableRole = {
  code: string
  name: string
  description: string | null
}

export class UserCreationError extends Error {
  readonly code: 'DUPLICATE_LOGIN' | 'ROLE_NOT_FOUND'

  constructor(code: UserCreationError['code'], message: string) {
    super(message)
    this.name = 'UserCreationError'
    this.code = code
  }
}

export async function authorizeAdminUserCreation(): Promise<AuthorizedActor> {
  const actor = await authorize({ permission: 'users.manage' })
  if (!isUserCreatorLogin(actor.login)) {
    throw new AuthorizationError('FORBIDDEN', 'Создание пользователей доступно только администратору.')
  }
  return actor
}

export async function getAssignableRoles(): Promise<AssignableRole[]> {
  const pool = await getMsuSchedDbPool()
  const result = await pool.request().query<{
    code: string
    name: string
    description: string | null
  }>(`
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
  `)
  return result.recordset ?? []
}

export async function createAppUser(input: NewUserInput, actor: AuthorizedActor): Promise<number> {
  const pool = await getMsuSchedDbPool()
  const passwordHash = await hashPassword(input.password)
  const effectiveFacultyId = input.facultyId ?? (input.scopeType === 'faculty' ? input.scopeId : null)
  const transaction = new sql.Transaction(pool)

  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const existing = await new sql.Request(transaction)
      .input('login', sql.NVarChar(255), input.login)
      .query<{ id: number }>(`
        SELECT TOP (1) id
        FROM dbo.AppUser WITH (UPDLOCK, HOLDLOCK)
        WHERE login = @login;
      `)

    if (existing.recordset?.[0]) {
      throw new UserCreationError('DUPLICATE_LOGIN', 'Пользователь с таким логином уже существует.')
    }

    const roleResult = await new sql.Request(transaction)
      .input('role_code', sql.NVarChar(80), input.roleCode)
      .query<{ id: number }>(`
        SELECT TOP (1) id
        FROM dbo.[Role]
        WHERE code = @role_code
          AND is_active = 1;
      `)
    const roleId = roleResult.recordset?.[0]?.id
    if (!roleId) {
      throw new UserCreationError('ROLE_NOT_FOUND', 'Выбранная роль не найдена или отключена.')
    }

    const inserted = await new sql.Request(transaction)
      .input('login', sql.NVarChar(255), input.login)
      .input('password_hash', sql.NVarChar(255), passwordHash)
      .input('display_name', sql.NVarChar(255), input.fio)
      .input('fio', sql.NVarChar(255), input.fio)
      .input('email', sql.NVarChar(320), input.email || null)
      .input('phone', sql.NVarChar(32), input.phone || null)
      .input('faculty_id', sql.Int, effectiveFacultyId)
      .query<{ id: number }>(`
        INSERT INTO dbo.AppUser
        (
          login, password_hash, display_name, fio, email, phone,
          faculty_id, is_active, legacy_source
        )
        OUTPUT INSERTED.id
        VALUES
        (
          @login, @password_hash, @display_name, @fio, @email, @phone,
          @faculty_id, 1, N'manual'
        );
      `)
    const userId = Number(inserted.recordset?.[0]?.id)
    if (!Number.isInteger(userId) || userId <= 0) throw new Error('Не удалось получить ID пользователя.')

    await new sql.Request(transaction)
      .input('user_id', sql.BigInt, userId)
      .input('role_id', sql.Int, roleId)
      .input('scope_type', sql.NVarChar(30), input.scopeType)
      .input('scope_id', sql.Int, input.scopeId)
      .input('granted_by', sql.BigInt, actor.appUserId)
      .query(`
        UPDATE dbo.AppUser
        SET external_subject = N'local:' + CONVERT(nvarchar(30), @user_id),
            updated_at = SYSUTCDATETIME()
        WHERE id = @user_id;

        INSERT INTO dbo.UserRoleScope
        (
          user_id, role_id, scope_type, scope_id, granted_by
        )
        VALUES
        (
          @user_id, @role_id, @scope_type, @scope_id, @granted_by
        );
      `)

    await transaction.commit()
    return userId
  } catch (error) {
    try {
      await transaction.rollback()
    } catch {
      // SQL Server мог уже откатить транзакцию; сохраняем исходную ошибку.
    }
    const number = typeof error === 'object' && error !== null && 'number' in error
      ? Number(error.number)
      : null
    if (number === 2601 || number === 2627) {
      throw new UserCreationError('DUPLICATE_LOGIN', 'Пользователь с таким логином уже существует.')
    }
    throw error
  }
}
