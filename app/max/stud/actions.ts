'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { findStudentByPhone } from '@/lib/max/student-auth'
import { clearMaxStudentSession, setMaxStudentSession } from '@/lib/max/student-session'
import { inspectMaxContact, inspectMaxInitData, type MaxContactPayload } from '@/lib/max/auth-core'

export type MaxStudentLoginResult = { success: boolean; message?: string; diagnosticId?: string; reason?: string }

type MaxClientContext = {
  platform?: string
  version?: string
}

function safeClientLabel(value: unknown): string {
  const label = String(value ?? '').trim()
  return /^[\w.-]{1,40}$/.test(label) ? label : 'unknown'
}

function logMaxAuth(
  level: 'info' | 'warn' | 'error',
  event: string,
  details: Record<string, unknown>
): void {
  console[level]('[max-auth]', { event, ...details })
}

function failed(message: string, diagnosticId: string, reason?: string): MaxStudentLoginResult {
  return { success: false, message, diagnosticId, reason }
}

async function finishLogin(phone: string, diagnosticId: string, source: 'max' | 'development'): Promise<MaxStudentLoginResult> {
  try {
    const student = await findStudentByPhone(phone)
    logMaxAuth(student.status === 'found' ? 'info' : 'warn', 'student_lookup', {
      diagnosticId,
      source,
      status: student.status
    })
    if (student.status === 'invalid') return failed('Введите корректный российский номер телефона.', diagnosticId)
    if (student.status === 'not-found') return failed('Студент с таким номером не найден в базе университета.', diagnosticId)
    if (student.status === 'ambiguous') return failed('Номер связан с несколькими студентами. Обратитесь в учебную часть.', diagnosticId)
    if (student.status !== 'found') return failed('Не удалось определить студента.', diagnosticId)
    await setMaxStudentSession({
      studentId: student.studentId,
      personId: student.personId,
      displayName: student.displayName
    }, { diagnosticId, source })
    revalidatePath('/max/stud')
    logMaxAuth('info', 'login_succeeded', { diagnosticId, source })
    return { success: true }
  } catch (error) {
    logMaxAuth('error', 'login_failed', {
      diagnosticId,
      source,
      stage: 'student_lookup_or_session',
      errorName: error instanceof Error ? error.name : 'UnknownError'
    })
    return failed('Внутренняя ошибка входа. Попробуйте ещё раз.', diagnosticId)
  }
}

export async function loginMaxStudentDevelopment(phone: string): Promise<MaxStudentLoginResult> {
  const diagnosticId = randomUUID()
  if (process.env.NODE_ENV === 'production') return failed('Ручной вход доступен только локально.', diagnosticId)
  return await finishLogin(String(phone ?? ''), diagnosticId, 'development')
}

export async function loginMaxStudentContact(input: {
  initData: string
  contact: MaxContactPayload
  client?: MaxClientContext
}): Promise<MaxStudentLoginResult> {
  const diagnosticId = randomUUID()
  const startedAt = Date.now()
  const botToken = process.env.MAX_BOT_TOKEN
  const initData = String(input.initData ?? '')
  const contact = input.contact ?? { phone: '', authDate: '', hash: '' }
  const context = {
    diagnosticId,
    platform: safeClientLabel(input.client?.platform),
    version: safeClientLabel(input.client?.version),
    initDataLength: initData.length,
    contactPhonePresent: Boolean(contact.phone),
    contactAuthDatePresent: Boolean(contact.authDate),
    contactHashPresent: Boolean(contact.hash)
  }

  logMaxAuth('info', 'login_started', context)
  if (!botToken) {
    logMaxAuth('error', 'login_failed', { ...context, stage: 'configuration', reason: 'missing_bot_token' })
    return failed('Вход через MAX ещё не настроен на сервере.', diagnosticId)
  }

  const launch = inspectMaxInitData(initData, botToken)
  if (!launch.success) {
    logMaxAuth('warn', 'login_failed', {
      ...context,
      stage: 'launch',
      reason: launch.reason,
      durationMs: Date.now() - startedAt
    })
    return failed('Не удалось подтвердить запуск приложения в MAX.', diagnosticId, launch.reason)
  }

  const verifiedContact = inspectMaxContact(contact, launch.userId, botToken)
  if (!verifiedContact.success) {
    logMaxAuth('warn', 'login_failed', {
      ...context,
      stage: 'contact',
      reason: verifiedContact.reason,
      durationMs: Date.now() - startedAt
    })
    return failed('MAX не подтвердил переданный номер телефона.', diagnosticId, verifiedContact.reason)
  }

  logMaxAuth('info', 'max_identity_verified', {
    diagnosticId,
    platform: context.platform,
    version: context.version,
    durationMs: Date.now() - startedAt
  })
  return await finishLogin(verifiedContact.phone, diagnosticId, 'max')
}

export async function logoutMaxStudent(): Promise<void> {
  await clearMaxStudentSession()
  revalidatePath('/max/stud')
}
