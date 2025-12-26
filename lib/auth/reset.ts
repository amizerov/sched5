import { SignJWT, jwtVerify } from 'jose'

export type ResetTokenPayload = {
  purpose: 'password-reset'
  login: string
}

type ResetJwtPayload = ResetTokenPayload & {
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

export async function signPasswordResetToken(login: string, expiresInSeconds: number): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000)
  const payload: ResetTokenPayload = {
    purpose: 'password-reset',
    login,
  }

  return await new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + expiresInSeconds)
    .sign(getSecretKey())
}

export async function verifyPasswordResetToken(token: string | undefined | null): Promise<ResetJwtPayload | null> {
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ['HS256'],
    })

    const typed = payload as unknown as ResetJwtPayload
    if (typed?.purpose !== 'password-reset') return null
    if (!typed?.login) return null

    return typed
  } catch {
    return null
  }
}
