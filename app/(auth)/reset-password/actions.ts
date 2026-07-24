'use server'

import { setUserPassword } from '@/lib/auth/users'
import { verifyPasswordResetToken } from '@/lib/auth/reset'
import { redirect } from 'next/navigation'

export type ResetPasswordState =
  | { ok: true }
  | {
      ok: false
      message: string
      errors?: {
        password?: string[]
        confirmPassword?: string[]
        token?: string[]
      }
    }

function normalizePassword(value: unknown) {
  return String(value ?? '')
}

export async function resetPasswordAction(
  _prevState: ResetPasswordState | null,
  formData: FormData
): Promise<ResetPasswordState> {
  const token = String(formData.get('token') ?? '')
  const password = normalizePassword(formData.get('password'))
  const confirmPassword = normalizePassword(formData.get('confirmPassword'))

  const errors: NonNullable<Exclude<ResetPasswordState, { ok: true }>['errors']> = {}

  if (!token) errors.token = ['Некорректная ссылка']

  if (!password) errors.password = ['Введите новый пароль']
  if (password && password.length < 8) errors.password = ['Пароль должен содержать не менее 8 символов']
  if (password && password.length > 128) errors.password = ['Пароль должен быть не длиннее 128 символов']

  if (!confirmPassword) errors.confirmPassword = ['Повторите пароль']
  if (password && confirmPassword && password !== confirmPassword) {
    errors.confirmPassword = ['Пароли не совпадают']
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: 'Проверьте поля формы', errors }
  }

  const payload = await verifyPasswordResetToken(token)
  if (!payload) {
    return { ok: false, message: 'Ссылка недействительна или устарела', errors: { token: ['Ссылка недействительна'] } }
  }

  const updated = await setUserPassword(payload.login, password)
  if (!updated) {
    return { ok: false, message: 'Пользователь не найден', errors: { token: ['Пользователь не найден'] } }
  }

  // After reset, send user to login.
  redirect('/login')
}
