'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { getSessionFromCookies } from '@/lib/auth/session'
import { setUserPassword, verifyCredentials } from '@/lib/auth/users'
import { validatePasswordChange, type PasswordChangeErrors } from '@/lib/auth/password-change-core'
import { updateUserAvatar, updateUserProfile } from '@/lib/auth/profile'

const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024

export type ChangePasswordState =
  | { ok: true; message: string }
  | { ok: false; message: string; errors?: PasswordChangeErrors }

function cleanText(value: FormDataEntryValue | null, maxLength: number): string {
  return String(value ?? '').trim().slice(0, maxLength)
}

export async function saveProfileAction(formData: FormData) {
  const session = await getSessionFromCookies()
  if (!session) redirect('/login?next=/profile')

  await updateUserProfile(session.login, {
    fio: cleanText(formData.get('fio'), 32),
    phone: cleanText(formData.get('phone'), 32),
    email: cleanText(formData.get('email'), 255)
  })

  revalidatePath('/', 'layout')
  revalidatePath('/profile')
  redirect('/profile')
}

export async function saveAvatarAction(formData: FormData) {
  const session = await getSessionFromCookies()
  if (!session) redirect('/login?next=/profile')

  const file = formData.get('avatar')
  if (!(file instanceof File) || file.size === 0) redirect('/profile')
  if (!file.type.startsWith('image/') || file.size > MAX_AVATAR_SIZE_BYTES) redirect('/profile')

  const bytes = Buffer.from(await file.arrayBuffer())
  await updateUserAvatar(session.login, bytes)

  revalidatePath('/', 'layout')
  revalidatePath('/profile')
  redirect('/profile')
}

export async function changePasswordAction(
  _previousState: ChangePasswordState | null,
  formData: FormData
): Promise<ChangePasswordState> {
  const session = await getSessionFromCookies()
  if (!session) {
    return { ok: false, message: 'Сессия завершена. Войдите в систему повторно.' }
  }

  const input = {
    currentPassword: String(formData.get('currentPassword') ?? ''),
    newPassword: String(formData.get('newPassword') ?? ''),
    confirmPassword: String(formData.get('confirmPassword') ?? '')
  }
  const errors = validatePasswordChange(input)
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: 'Проверьте поля формы.', errors }
  }

  const verified = await verifyCredentials(session.login, input.currentPassword)
  if (!verified || verified.userId !== session.userId) {
    return {
      ok: false,
      message: 'Текущий пароль указан неверно.',
      errors: { currentPassword: ['Текущий пароль указан неверно'] }
    }
  }

  const updated = await setUserPassword(session.login, input.newPassword)
  if (!updated) return { ok: false, message: 'Не удалось изменить пароль.' }

  return { ok: true, message: 'Пароль успешно изменён.' }
}
