'use server'

import { signPasswordResetToken } from '@/lib/auth/reset'
import { authorize } from '@/lib/auth/authorization'

export type AdminResetState =
  | { ok: true; url: string; message: string }
  | {
      ok: false
      message: string
      errors?: {
        login?: string[]
      }
    }

function safeLogin(value: unknown): string {
  return String(value ?? '').trim()
}

export async function generateResetLinkAction(
  _prevState: AdminResetState | null,
  formData: FormData
): Promise<AdminResetState> {
  await authorize({ permission: 'users.manage' })

  const login = safeLogin(formData.get('login'))

  if (!login) {
    return { ok: false, message: 'Введите логин', errors: { login: ['Введите логин'] } }
  }

  const ttlSeconds = Number.parseInt(process.env.RESET_TOKEN_TTL_SECONDS ?? '3600', 10)
  const expiresInSeconds = Number.isFinite(ttlSeconds) && ttlSeconds > 60 ? ttlSeconds : 3600

  const token = await signPasswordResetToken(login, expiresInSeconds)

  const url = `/reset-password?token=${encodeURIComponent(token)}`

  return {
    ok: true,
    url,
    message: 'Ссылка для сброса сгенерирована. Передайте её пользователю.',
  }
}
