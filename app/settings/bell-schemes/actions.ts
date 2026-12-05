'use server'

import { authorize, authorizeSectionAccess } from '@/lib/auth/authorization'
import {
  deleteBellScheme,
  fetchBellSchemes,
  getCurrentUserFacultyId,
  fetchParaNumbers,
  saveBellScheme,
  type BellSchemeRecord,
  type BellSchemeSlot
} from '@/lib/bell-schemes'

export type BellSchemeActionResult =
  | { success: true; message: string; schemes: BellSchemeRecord[]; savedId?: number }
  | { success: false; message: string }

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export async function authorizeBellSchemeManagement() {
  const userFacultetId = await getCurrentUserFacultyId()
  try {
    const actor = await authorize({ permission: 'rules.manage', resource: { type: 'university', id: null } })
    if (actor.scopeType === 'university' && actor.roleCode === 'system_admin') {
      return { userFacultetId: null, canManageAll: true }
    }
  } catch {
    // Проверяем факультетный доступ ниже. Отсутствие университетского права — штатный случай.
  }
  if (userFacultetId == null) throw new Error('Для управления схемами звонков требуется привязка к факультету или роль системного администратора.')
  await authorize({ permission: 'rules.manage', resource: { type: 'faculty', id: userFacultetId } })
  return { userFacultetId, canManageAll: false }
}

export async function canAccessBellSchemeEditor(): Promise<boolean> {
  try {
    await authorizeSectionAccess('section.settings.view')
    await authorizeBellSchemeManagement()
    return true
  } catch {
    return false
  }
}

function minutes(value: string): number {
  const [hours, mins] = value.split(':').map(Number)
  return hours * 60 + mins
}

async function validateSlots(slots: BellSchemeSlot[]): Promise<string | null> {
  const paraNumbers = await fetchParaNumbers()
  if (slots.length !== paraNumbers.length || slots.length === 0) {
    return 'Заполните время для всех пар.'
  }

  const expectedIds = new Set(paraNumbers.map((item) => item.id))
  const actualIds = new Set(slots.map((slot) => Number(slot.paraNumId)))
  if (actualIds.size !== expectedIds.size || [...expectedIds].some((id) => !actualIds.has(id))) {
    return 'Состав пар изменился. Обновите страницу и повторите сохранение.'
  }

  const ordered = [...slots].sort((left, right) => left.number - right.number)
  let previousEnd = -1
  for (const slot of ordered) {
    if (!TIME_PATTERN.test(slot.startTime) || !TIME_PATTERN.test(slot.endTime)) {
      return `Укажите корректное время для ${slot.number}-й пары.`
    }
    const start = minutes(slot.startTime)
    const end = minutes(slot.endTime)
    if (end <= start) return `Окончание ${slot.number}-й пары должно быть позже начала.`
    if (start < previousEnd) return `${slot.number}-я пара пересекается с предыдущей.`
    previousEnd = end
  }
  return null
}

export async function saveBellSchemeAction(input: {
  id: number | null
  name: string
  description: string
  facultetId: number
  slots: BellSchemeSlot[]
}): Promise<BellSchemeActionResult> {
  try {
    const access = await authorizeBellSchemeManagement()
    const id = input.id == null ? null : Number(input.id)
    const facultetId = Number(input.facultetId)
    if (!Number.isSafeInteger(facultetId) || facultetId <= 0) return { success: false, message: 'Выберите факультет.' }
    if (access.userFacultetId != null && access.userFacultetId !== facultetId) return { success: false, message: 'Нельзя сохранить схему другого факультета.' }
    if (id != null) {
      const visible = await fetchBellSchemes(true, access.userFacultetId)
      if (!visible.some((scheme) => scheme.id === id)) return { success: false, message: 'Схема звонков недоступна для текущего пользователя.' }
    }
    const name = String(input.name ?? '').trim()
    const description = String(input.description ?? '').trim()
    if (id != null && (!Number.isSafeInteger(id) || id <= 0)) return { success: false, message: 'Некорректный идентификатор схемы.' }
    if (!name) return { success: false, message: 'Введите название схемы.' }
    if (name.length > 255) return { success: false, message: 'Название не должно быть длиннее 255 символов.' }

    const slots = (input.slots ?? []).map((slot) => ({
      paraNumId: Number(slot.paraNumId),
      number: Number(slot.number),
      startTime: String(slot.startTime ?? '').trim(),
      endTime: String(slot.endTime ?? '').trim()
    }))
    const validationError = await validateSlots(slots)
    if (validationError) return { success: false, message: validationError }

    const savedId = await saveBellScheme({ id, name, description, facultetId, slots })
    if (!Number.isSafeInteger(savedId) || savedId <= 0) throw new Error('База данных не вернула идентификатор схемы.')
    return {
      success: true,
      message: id == null ? 'Схема звонков создана.' : 'Схема звонков сохранена.',
      schemes: await fetchBellSchemes(true, access.userFacultetId),
      savedId
    }
  } catch (error) {
    console.error('saveBellSchemeAction error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить схему звонков.' }
  }
}

export async function deleteBellSchemeAction(idValue: number): Promise<BellSchemeActionResult> {
  try {
    const access = await authorizeBellSchemeManagement()
    const id = Number(idValue)
    if (!Number.isSafeInteger(id) || id <= 0) return { success: false, message: 'Некорректный идентификатор схемы.' }
    const visible = await fetchBellSchemes(true, access.userFacultetId)
    if (!visible.some((scheme) => scheme.id === id)) return { success: false, message: 'Схема звонков недоступна для текущего пользователя.' }
    await deleteBellScheme(id)
    return {
      success: true,
      message: 'Схема звонков удалена.',
      schemes: await fetchBellSchemes(true, access.userFacultetId)
    }
  } catch (error) {
    console.error('deleteBellSchemeAction error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось удалить схему звонков.' }
  }
}
