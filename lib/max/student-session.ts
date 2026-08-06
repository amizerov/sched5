import 'server-only'

import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

const COOKIE_NAME = 'max_stud_session'
const SESSION_SECONDS = 60 * 60 * 24 * 30

export type MaxStudentSession = {
  studentId: number
  displayName: string
}

function secret(): Uint8Array {
  const value = process.env.MAX_SESSION_SECRET || process.env.AUTH_SECRET
  if (!value) throw new Error('MAX_SESSION_SECRET или AUTH_SECRET не задан.')
  return new TextEncoder().encode(value)
}

export async function setMaxStudentSession(session: MaxStudentSession): Promise<void> {
  const token = await new SignJWT({ studentId: session.studentId, displayName: session.displayName })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject('max-student')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secret())
  const store = await cookies()
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/max',
    maxAge: SESSION_SECONDS
  })
}

export async function getMaxStudentSession(): Promise<MaxStudentSession | null> {
  const store = await cookies()
  const token = store.get(COOKIE_NAME)?.value
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ['HS256'],
      subject: 'max-student'
    })
    const studentId = Number(payload.studentId)
    const displayName = String(payload.displayName ?? '').trim()
    return Number.isSafeInteger(studentId) && studentId > 0 && displayName
      ? { studentId, displayName }
      : null
  } catch {
    return null
  }
}

export async function clearMaxStudentSession(): Promise<void> {
  const store = await cookies()
  store.set(COOKIE_NAME, '', { path: '/max', expires: new Date(0) })
}
