export type SeriesSlotTimeOverride = boolean | null

function positiveIntegerOrNull(value: unknown): number | null {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : null
}

export function normalizeSeriesSlotWriteTimeSemantics(args: {
  paraNumId: unknown
  paraNum: unknown
  timeOverride: unknown
}): {
  paraNumId: number | null
  paraNum: number | null
  timeOverride: SeriesSlotTimeOverride
} {
  const paraNumId = positiveIntegerOrNull(args.paraNumId)
  const paraNum = positiveIntegerOrNull(args.paraNum)

  if (paraNumId == null && paraNum == null) {
    return { paraNumId: null, paraNum: null, timeOverride: null }
  }
  if (paraNumId == null || paraNum == null) {
    throw new Error('Нормативная пара размещения должна содержать одновременно paraNumId и paraNum')
  }

  return {
    paraNumId,
    paraNum,
    timeOverride: typeof args.timeOverride === 'boolean' ? args.timeOverride : null
  }
}

export function resolveLoadedSeriesSlotTimeOverride(args: {
  columnAvailable: boolean
  persistedValue: unknown
  inferredValue: SeriesSlotTimeOverride
}): SeriesSlotTimeOverride {
  if (!args.columnAvailable) return args.inferredValue
  return typeof args.persistedValue === 'boolean' ? args.persistedValue : null
}
