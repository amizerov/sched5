'use server'

import { revalidatePath } from 'next/cache'
import { authorize } from '@/lib/auth/authorization'
import { rowVersionToHex } from '@/lib/row-version'
import {
  fetchTimeProfileIdentity,
  fetchTimeProfileOptions,
  fetchTimeProfiles,
  insertTimeProfile,
  removeTimeProfile,
  updateTimeProfileRecord,
  validateTimeProfileReferences,
  type TimeProfileAdminRecord,
  type TimeProfileOptions
} from '@/lib/time-profile-admin-server'
import {
  validateTimeProfileInput,
  type TimeProfileMutationInput
} from '@/lib/time-profile-admin-model'

export type TimeProfileMutationResult =
  | {
      success: true
      message: string
      profiles: TimeProfileAdminRecord[]
      savedId?: number
    }
  | {
      success: false
      message: string
      code?: 'ROW_VERSION_CONFLICT'
    }

function positiveId(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

function failure(error: unknown, fallback: string): Extract<TimeProfileMutationResult, { success: false }> {
  const message = error instanceof Error ? error.message : String(error ?? '')
  if (/51113|профиль уже изменён|ROW_VERSION_(?:CONFLICT|REQUIRED):TimeProfile/i.test(message)) {
    return {
      success: false,
      code: 'ROW_VERSION_CONFLICT',
      message: 'Профиль уже изменён другим пользователем. Загрузите актуальные данные.'
    }
  }
  if (/UX_TimetableTimeProfile_Default|51110/i.test(message)) {
    return { success: false, message: 'У расписания уже есть профиль по умолчанию.' }
  }
  if (/UX_TimetableTimeProfile_Exact|51111/i.test(message)) {
    return { success: false, message: 'Для этого расписания, уровня, курса и формы профиль уже существует.' }
  }
  if (/51112/i.test(message)) return { success: false, message: 'Профиль времени не найден.' }
  return { success: false, message: message || fallback }
}

async function requireTimetableEdit(timetableId: number) {
  await authorize({
    permission: 'schedule.edit',
    resource: { type: 'timetable', id: timetableId }
  })
}

export async function getTimeProfiles(timetableIdValue: number): Promise<TimeProfileAdminRecord[]> {
  const timetableId = positiveId(timetableIdValue)
  if (!timetableId) throw new Error('Некорректное расписание.')
  await requireTimetableEdit(timetableId)
  return fetchTimeProfiles({ timetableId })
}

export async function getTimeProfile(profileIdValue: number): Promise<TimeProfileAdminRecord | null> {
  const profileId = positiveId(profileIdValue)
  if (!profileId) return null
  const identity = await fetchTimeProfileIdentity(profileId)
  if (!identity) return null
  await requireTimetableEdit(identity.timetableId)
  return (await fetchTimeProfiles({ timetableId: identity.timetableId, profileId }))[0] ?? null
}

export async function getTimeProfileOptions(timetableIdValue: number): Promise<TimeProfileOptions> {
  const timetableId = positiveId(timetableIdValue)
  if (!timetableId) throw new Error('Некорректное расписание.')
  await requireTimetableEdit(timetableId)
  return fetchTimeProfileOptions()
}

export async function createTimeProfile(input: TimeProfileMutationInput): Promise<TimeProfileMutationResult> {
  try {
    const validation = validateTimeProfileInput(input)
    if (!validation.success) return validation
    await requireTimetableEdit(validation.value.timetableId)
    const referenceError = await validateTimeProfileReferences(validation.value)
    if (referenceError) return { success: false, message: referenceError }

    const created = await insertTimeProfile(validation.value)
    revalidatePath(`/schedule/timetable/${validation.value.timetableId}/time-profiles`)
    return {
      success: true,
      message: 'Профиль времени создан.',
      profiles: await fetchTimeProfiles({ timetableId: validation.value.timetableId }),
      savedId: created.id
    }
  } catch (error) {
    console.error('createTimeProfile error:', error)
    return failure(error, 'Не удалось создать профиль времени.')
  }
}

export async function updateTimeProfile(input: TimeProfileMutationInput & {
  id: number
  rowVersion: string
}): Promise<TimeProfileMutationResult> {
  try {
    const id = positiveId(input.id)
    const rowVersion = rowVersionToHex(input.rowVersion)
    if (!id) return { success: false, message: 'Некорректный профиль времени.' }
    if (!rowVersion) return { success: false, message: 'Не удалось проверить версию профиля. Обновите страницу.' }
    const validation = validateTimeProfileInput(input)
    if (!validation.success) return validation

    const identity = await fetchTimeProfileIdentity(id)
    if (!identity || identity.timetableId !== validation.value.timetableId) {
      return { success: false, message: 'Профиль времени не найден.' }
    }
    await requireTimetableEdit(identity.timetableId)
    const referenceError = await validateTimeProfileReferences(validation.value)
    if (referenceError) return { success: false, message: referenceError }

    await updateTimeProfileRecord({ id, rowVersion, input: validation.value })
    revalidatePath(`/schedule/timetable/${identity.timetableId}/time-profiles`)
    return {
      success: true,
      message: 'Профиль времени сохранён.',
      profiles: await fetchTimeProfiles({ timetableId: identity.timetableId }),
      savedId: id
    }
  } catch (error) {
    console.error('updateTimeProfile error:', error)
    return failure(error, 'Не удалось сохранить профиль времени.')
  }
}

export async function deleteTimeProfile(profileIdValue: number, rowVersionValue: string): Promise<TimeProfileMutationResult> {
  try {
    const id = positiveId(profileIdValue)
    const rowVersion = rowVersionToHex(rowVersionValue)
    if (!id) return { success: false, message: 'Некорректный профиль времени.' }
    if (!rowVersion) return { success: false, message: 'Не удалось проверить версию профиля. Обновите страницу.' }
    const identity = await fetchTimeProfileIdentity(id)
    if (!identity) return { success: false, message: 'Профиль времени не найден.' }
    await requireTimetableEdit(identity.timetableId)
    await removeTimeProfile({ id, timetableId: identity.timetableId, rowVersion })
    revalidatePath(`/schedule/timetable/${identity.timetableId}/time-profiles`)
    return {
      success: true,
      message: 'Профиль времени удалён.',
      profiles: await fetchTimeProfiles({ timetableId: identity.timetableId })
    }
  } catch (error) {
    console.error('deleteTimeProfile error:', error)
    return failure(error, 'Не удалось удалить профиль времени.')
  }
}

