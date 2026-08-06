'use server'

import { revalidatePath } from 'next/cache'
import { findStudentByPhone } from '@/lib/max/student-auth'
import { clearMaxStudentSession, setMaxStudentSession } from '@/lib/max/student-session'
import { verifyMaxContact, verifyMaxInitData, type MaxContactPayload } from '@/lib/max/auth-core'

export type MaxStudentLoginResult = { success: boolean; message?: string }

async function finishLogin(phone: string): Promise<MaxStudentLoginResult> {
  const student = await findStudentByPhone(phone)
  if (student.status === 'invalid') return { success: false, message: 'Введите корректный российский номер телефона.' }
  if (student.status === 'not-found') return { success: false, message: 'Студент с таким номером не найден в составах расписания.' }
  if (student.status === 'ambiguous') return { success: false, message: 'Номер связан с несколькими студентами. Обратитесь в учебную часть.' }
  if (student.status !== 'found') return { success: false, message: 'Не удалось определить студента.' }
  await setMaxStudentSession({ studentId: student.studentId, displayName: student.displayName })
  revalidatePath('/max/stud')
  return { success: true }
}

export async function loginMaxStudentDevelopment(phone: string): Promise<MaxStudentLoginResult> {
  if (process.env.NODE_ENV === 'production') return { success: false, message: 'Ручной вход доступен только локально.' }
  return await finishLogin(String(phone ?? ''))
}

export async function loginMaxStudentContact(input: {
  initData: string
  contact: MaxContactPayload
}): Promise<MaxStudentLoginResult> {
  const botToken = process.env.MAX_BOT_TOKEN
  if (!botToken) return { success: false, message: 'Вход через MAX ещё не настроен на сервере.' }
  const launch = verifyMaxInitData(String(input.initData ?? ''), botToken)
  if (!launch) return { success: false, message: 'Не удалось подтвердить запуск приложения в MAX.' }
  const phone = verifyMaxContact(input.contact, launch.userId, botToken)
  if (!phone) return { success: false, message: 'MAX не подтвердил переданный номер телефона.' }
  return await finishLogin(phone)
}

export async function logoutMaxStudent(): Promise<void> {
  await clearMaxStudentSession()
  revalidatePath('/max/stud')
}
