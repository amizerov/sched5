export function normalizeSeriesSlotIdForSave(value: unknown): number | null {
  if (value == null) return null

  const id = Number(value)
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Некорректный идентификатор размещения серии')
  }

  return id
}
