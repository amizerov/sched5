'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { getSessionFromCookies } from '@/lib/auth/session'
import { updateUserAvatar, updateUserProfile } from '@/lib/auth/profile'

const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024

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