'use server'

import { redirect } from 'next/navigation'
import { setSessionCookie, signSession } from '@/lib/auth/session'
import { verifyCredentials } from '@/lib/auth/users'

export type LoginState =
  | {
      ok: true
    }
  | {
      ok: false
      message: string
      errors?: {
        email?: string[]
        password?: string[]
      }
    }

function safeNextPath(value: unknown): string {
  if (typeof value !== 'string') return '/'
  const trimmed = value.trim()
  if (!trimmed.startsWith('/')) return '/'
  if (trimmed.startsWith('//')) return '/'
  return trimmed
}

export async function loginAction(_prevState: LoginState | null, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')

  const errors: NonNullable<Exclude<LoginState, { ok: true }>['errors']> = {}

  if (!email) errors.email = ['Введите логин']
  if (!password) errors.password = ['Введите пароль']

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: 'Проверьте поля формы', errors }
  }

  const user = await verifyCredentials(email, password)
  if (!user) {
    return { ok: false, message: 'Неверный логин или пароль' }
  }

  const maxAgeSeconds = 60 * 60 * 24 * 7 // 7 дней
  const token = await signSession(
    {
      userId: user.userId,
      login: user.login,
      displayName: user.displayName,
      facultyId: user.facultyId,
    },
    maxAgeSeconds
  )

  await setSessionCookie(token, maxAgeSeconds)

  redirect('/')
}
