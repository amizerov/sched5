import 'server-only'

import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'

const COOKIE_NAME = 'max_stud_session'
const SESSION_SECONDS = 60 * 60 * 24 * 30

export type MaxStudentSession = {
  studentId: number
  personId: number
  displayName: string
}

type MaxSessionLogContext = {
  diagnosticId?: string
  source?: 'max' | 'development'
}

function logMaxSession(
  level: 'info' | 'warn',
  event: string,
  details: Record<string, unknown>
): void {
  console[level]('[max-auth]', { event, ...details })
}

function secret(): Uint8Array {
  const value = process.env.MAX_SESSION_SECRET || process.env.AUTH_SECRET
  if (!value) throw new Error('MAX_SESSION_SECRET или AUTH_SECRET не задан.')
  return new TextEncoder().encode(value)
}

export async function setMaxStudentSession(
  session: MaxStudentSession,
  context: MaxSessionLogContext = {}
): Promise<void> {
  const token = await new SignJWT({
    studentId: session.studentId,
    personId: session.personId,
    displayName: session.displayName
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject('max-student')
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secret())
  const store = await cookies()
  const isProduction = process.env.NODE_ENV === 'production'
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/max',
    maxAge: SESSION_SECONDS
  })
  logMaxSession('info', 'session_cookie_set', {
    ...context,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    path: '/max'
  })
}

export async function getMaxStudentSession(): Promise<MaxStudentSession | null> {
  const store = await cookies()
  const token = store.get(COOKIE_NAME)?.value
  logMaxSession('info', 'session_cookie_present', { present: Boolean(token) })
  if (!token) {
    logMaxSession('info', 'getMaxStudentSession', { status: 'failure', reason: 'cookie_missing' })
    return null
  }
  try {
    const { payload } = await jwtVerify(token, secret(), {
      algorithms: ['HS256'],
      subject: 'max-student'
    })
    const studentId = Number(payload.studentId)
    const personId = Number(payload.personId)
    const displayName = String(payload.displayName ?? '').trim()
    const isValid = Number.isSafeInteger(studentId) && studentId > 0
      && Number.isSafeInteger(personId) && personId > 0
      && displayName
    if (!isValid) {
      logMaxSession('warn', 'getMaxStudentSession', { status: 'failure', reason: 'invalid_payload' })
      return null
    }
    logMaxSession('info', 'getMaxStudentSession', { status: 'success' })
    return { studentId, personId, displayName }
  } catch (error) {
    logMaxSession('warn', 'getMaxStudentSession', {
      status: 'failure',
      reason: 'verification_failed',
      errorName: error instanceof Error ? error.name : 'UnknownError'
    })
    return null
  }
}

export async function clearMaxStudentSession(): Promise<void> {
  const store = await cookies()
  store.set(COOKIE_NAME, '', { path: '/max', expires: new Date(0) })
}
