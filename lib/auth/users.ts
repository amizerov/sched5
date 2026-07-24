import { getMsuSchedDbPool, sql } from '@/lib/db'
import { hashPassword, verifyPassword } from '@/lib/auth/password'

export type AuthUser = {
  login: string
  displayName?: string
  facultyId?: number
  userId: string
}

export async function setUserPassword(login: string, newPassword: string): Promise<boolean> {
  const pool = await getMsuSchedDbPool()
  const request = pool.request()
  request.input('login', sql.NVarChar(255), login)
  request.input('passwordHash', sql.NVarChar(255), await hashPassword(newPassword))

  const result = await request.query(`
    UPDATE dbo.AppUser
    SET password_hash = @passwordHash,
        updated_at = SYSUTCDATETIME()
    WHERE login = @login
      AND is_active = 1
  `)

  return (result.rowsAffected?.[0] ?? 0) > 0
}

export async function verifyCredentials(login: string, password: string): Promise<AuthUser | null> {
  const pool = await getMsuSchedDbPool()
  const request = pool.request()
  request.input('login', sql.NVarChar(255), login)

  const result = await request.query<{
    id: number
    login: string
    password_hash: string | null
    display_name: string | null
    fio: string | null
    faculty_id: number | null
  }>(`
    SELECT TOP (1)
      id,
      login,
      password_hash,
      display_name,
      fio,
      faculty_id
    FROM dbo.AppUser
    WHERE login = @login
      AND is_active = 1
  `)

  const row = result.recordset?.[0]
  if (!row?.login || !row.password_hash) return null
  if (!(await verifyPassword(password, row.password_hash))) return null

  return {
    login: row.login,
    displayName: row.fio || row.display_name || row.login,
    facultyId: row.faculty_id == null ? undefined : Number(row.faculty_id),
    userId: `local:${row.id}`
  }
}
