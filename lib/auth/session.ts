import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

export const SESSION_COOKIE_NAME = 'session'

export type SessionPayload = {
  userId: string
  login: string
  displayName?: string
  facultyId?: number
  /** Поля старых сессий; удалить после истечения переходного периода. */
  unionName?: string
  nfirm?: number
}

type JwtPayload = SessionPayload & {
  iat: number
  exp: number
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET
  if (!secret) {
    throw new Error('AUTH_SECRET is not set')
  }
  return new TextEncoder().encode(secret)
}

export async function signSession(payload: SessionPayload, expiresInSeconds: number): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000)
  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .sign(getSecretKey())
}

export async function verifySession(token: string | undefined | null): Promise<JwtPayload | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ['HS256'],
    })

    return payload as unknown as JwtPayload
  } catch {
    return null
  }
}

export async function setSessionCookie(token: string, maxAgeSeconds: number) {
  const cookieStore = await cookies()
  cookieStore.set({
    name: SESSION_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeSeconds,
  })
}

export async function clearSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE_NAME)
}

export async function getSessionFromCookies(): Promise<JwtPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value
  return await verifySession(token)
}
