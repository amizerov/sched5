'use server'

import { authorize } from '@/lib/auth/authorization'
import {
  deleteBellScheme,
  fetchBellSchemes,
  fetchParaNumbers,
  saveBellScheme,
  type BellSchemeRecord,
  type BellSchemeSlot
} from '@/lib/bell-schemes'

export type BellSchemeActionResult =
  | { success: true; message: string; schemes: BellSchemeRecord[]; savedId?: number }
  | { success: false; message: string }

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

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
  slots: BellSchemeSlot[]
}): Promise<BellSchemeActionResult> {
  try {
    await authorize({ permission: 'rules.manage' })
    const id = input.id == null ? null : Number(input.id)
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

    const savedId = await saveBellScheme({ id, name, description, slots })
    if (!Number.isSafeInteger(savedId) || savedId <= 0) throw new Error('База данных не вернула идентификатор схемы.')
    return {
      success: true,
      message: id == null ? 'Схема звонков создана.' : 'Схема звонков сохранена.',
      schemes: await fetchBellSchemes(true),
      savedId
    }
  } catch (error) {
    console.error('saveBellSchemeAction error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось сохранить схему звонков.' }
  }
}

export async function deleteBellSchemeAction(idValue: number): Promise<BellSchemeActionResult> {
  try {
    await authorize({ permission: 'rules.manage' })
    const id = Number(idValue)
    if (!Number.isSafeInteger(id) || id <= 0) return { success: false, message: 'Некорректный идентификатор схемы.' }
    await deleteBellScheme(id)
    return {
      success: true,
      message: 'Схема звонков удалена.',
      schemes: await fetchBellSchemes(true)
    }
  } catch (error) {
    console.error('deleteBellSchemeAction error:', error)
    return { success: false, message: error instanceof Error ? error.message : 'Не удалось удалить схему звонков.' }
  }
}
