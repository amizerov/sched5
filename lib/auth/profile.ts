import { getMsuSchedDbPool, sql } from '@/lib/db'

export type UserProfile = {
  username: string
  fio: string
  phone: string
  email: string
  avatarSrc: string | null
}

function bufferToDataUrl(value: unknown): string | null {
  if (!value) return null

  const buffer = Buffer.isBuffer(value)
    ? value
    : value instanceof Uint8Array
      ? Buffer.from(value)
      : null

  if (!buffer || buffer.length === 0) return null

  const first = buffer[0]
  const second = buffer[1]
  const mime = first === 0x89 && second === 0x50
    ? 'image/png'
    : first === 0xff && second === 0xd8
      ? 'image/jpeg'
      : first === 0x47 && second === 0x49
        ? 'image/gif'
        : 'image/jpeg'

  return `data:${mime};base64,${buffer.toString('base64')}`
}

export async function getUserProfileByLogin(login: string): Promise<UserProfile | null> {
  const startedAt = performance.now()
  const poolStartedAt = performance.now()
  const pool = await getMsuSchedDbPool()
  if (process.env.NODE_ENV === 'development') {
    console.log(`[getUserProfileByLogin] DB connection: ${(performance.now() - poolStartedAt).toFixed(1)} ms`)
  }
  const request = pool.request()
  request.input('username', sql.NVarChar(255), login)

  const queryStartedAt = performance.now()
  const result = await request.query<{
    login: string
    fio: string | null
    phone: string | null
    email: string | null
    avatar: Buffer | null
  }>(`
    SELECT TOP 1 login, fio, phone, email, avatar
    FROM dbo.AppUser
    WHERE login = @username
      AND is_active = 1
  `)
  if (process.env.NODE_ENV === 'development') {
    console.log(`[getUserProfileByLogin] SQL query: ${(performance.now() - queryStartedAt).toFixed(1)} ms`)
    console.log(`[getUserProfileByLogin] total: ${(performance.now() - startedAt).toFixed(1)} ms`)
  }

  const row = result.recordset?.[0]
  if (!row) return null

  return {
    username: row.login,
    fio: row.fio ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    avatarSrc: bufferToDataUrl(row.avatar)
  }
}

export async function ensureUserProfile(login: string): Promise<UserProfile> {
  const existing = await getUserProfileByLogin(login)
  if (existing) return existing
  throw new Error(`Активный пользователь AppUser с логином "${login}" не найден.`)
}

export async function updateUserProfile(login: string, data: { fio: string; phone: string; email: string }) {
  await ensureUserProfile(login)

  const pool = await getMsuSchedDbPool()
  const request = pool.request()
  request.input('username', sql.NVarChar(255), login)
  request.input('fio', sql.NVarChar(32), data.fio)
  request.input('phone', sql.NVarChar(32), data.phone)
  request.input('email', sql.NVarChar(255), data.email)

  await request.query(`
    UPDATE dbo.AppUser
    SET fio = @fio,
        display_name = COALESCE(NULLIF(@fio, N''), display_name, login),
        phone = @phone,
        email = @email,
        updated_at = SYSUTCDATETIME()
    WHERE login = @username
      AND is_active = 1
  `)
}

export async function updateUserAvatar(login: string, avatar: Buffer) {
  await ensureUserProfile(login)

  const pool = await getMsuSchedDbPool()
  const request = pool.request()
  request.input('username', sql.NVarChar(255), login)
  request.input('avatar', sql.VarBinary(sql.MAX), avatar)

  await request.query(`
    UPDATE dbo.AppUser
    SET avatar = @avatar,
        updated_at = SYSUTCDATETIME()
    WHERE login = @username
      AND is_active = 1
  `)
}
