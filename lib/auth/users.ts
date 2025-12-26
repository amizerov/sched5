import { getDbPool, sql } from '@/lib/db'

export type AuthUser = {
  login: string
  unionName?: string
  nfirm?: number
  userId: string
}

export async function setUserPassword(login: string, newPassword: string): Promise<boolean> {
  const pool = await getDbPool()

  const request1 = pool.request()
  request1.input('login', sql.NVarChar(255), login)
  request1.input('password', sql.NVarChar(255), newPassword)

  const result1 = await request1.query(`
    UPDATE dbo.Firm_Manager
    SET Password = @password
    WHERE User_Login = @login
  `)

  const request2 = pool.request()
  request2.input('login', sql.NVarChar(255), login)
  request2.input('password', sql.NVarChar(255), newPassword)

  const result2 = await request2.query(`
    UPDATE dbo.Firm_Insp
    SET Password = @password
    WHERE User_Login = @login
  `)

  const rows = (result1.rowsAffected?.[0] ?? 0) + (result2.rowsAffected?.[0] ?? 0)
  return rows > 0
}

/**
 * Verifies credentials against existing DB tables.
 *
 * NOTE: Current DB schema appears to store passwords in plaintext (nvarchar(15)).
 * This function matches that behavior. Consider migrating to hashed passwords later.
 */
export async function verifyCredentials(login: string, password: string): Promise<AuthUser | null> {
  // Dev-only built-in admin for quick local testing.
  // Do NOT rely on this in production.
  if (process.env.NODE_ENV !== 'production' && login === 'admin' && password === '123') {
    return {
      login: 'admin',
      unionName: 'admin',
      nfirm: 0,
      userId: 'dev:admin',
    }
  }

  const pool = await getDbPool()

  const request = pool.request()
  request.input('login', sql.NVarChar(255), login)
  request.input('password', sql.NVarChar(255), password)

  const result = await request.query<{
    User_Login: string
    Union_Name: string | null
    Nfirm: number | null
  }>(`
    SELECT TOP 1 User_Login, Union_Name, Nfirm
    FROM (
      SELECT User_Login, Union_Name, Nfirm
      FROM dbo.Firm_Manager
      WHERE User_Login = @login AND Password = @password

      UNION ALL

      SELECT User_Login, Union_Name, Nfirm
      FROM dbo.Firm_Insp
      WHERE User_Login = @login AND Password = @password AND Dostup = 1
    ) t
  `)

  const row = result.recordset?.[0]
  if (!row?.User_Login) return null

  const userId = [row.Union_Name ?? 'user', row.Nfirm ?? '0', row.User_Login].join(':')

  return {
    login: row.User_Login,
    unionName: row.Union_Name ?? undefined,
    nfirm: row.Nfirm ?? undefined,
    userId,
  }
}
