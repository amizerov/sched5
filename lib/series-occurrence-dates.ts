export type SeriesOccurrenceDate = {
  date: string
  weekNumber: number
}

type SeriesOccurrenceDateInput = {
  startDate: string
  endDate?: string | null
  dayOfWeek: number
  weeksCount: number
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
}

function parseDateOnly(value: string | null | undefined): Date | null {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  if (
    Number.isNaN(date.getTime())
    || date.getUTCFullYear() !== Number(match[1])
    || date.getUTCMonth() !== Number(match[2]) - 1
    || date.getUTCDate() !== Number(match[3])
  ) return null
  return date
}

function formatDateOnly(value: Date): string {
  return [
    value.getUTCFullYear(),
    String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0')
  ].join('-')
}

function positiveInteger(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function buildSeriesOccurrenceDates(input: SeriesOccurrenceDateInput): SeriesOccurrenceDate[] {
  const periodStart = parseDateOnly(input.startDate)
  const periodEnd = input.endDate ? parseDateOnly(input.endDate) : null
  const weeksCount = positiveInteger(input.weeksCount, 0)
  const dayOfWeek = Number(input.dayOfWeek)
  if (!periodStart || weeksCount <= 0 || !Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) return []
  if (input.endDate && !periodEnd) return []
  if (periodEnd && periodEnd < periodStart) return []

  const startWeek = Math.min(weeksCount, positiveInteger(input.startWeek, 1))
  const endWeek = Math.min(weeksCount, positiveInteger(input.endWeek, weeksCount))
  if (endWeek < startWeek) return []
  const skipWeeks = Math.max(0, Math.min(4, Math.trunc(Number(input.skipWeeks) || 0)))

  const startDayOfWeek = (periodStart.getUTCDay() + 6) % 7
  const firstWeekMonday = new Date(periodStart)
  firstWeekMonday.setUTCDate(firstWeekMonday.getUTCDate() - startDayOfWeek)

  const result: SeriesOccurrenceDate[] = []
  for (let weekNumber = startWeek; weekNumber <= endWeek; weekNumber += skipWeeks + 1) {
    const occurrence = new Date(firstWeekMonday)
    occurrence.setUTCDate(firstWeekMonday.getUTCDate() + (weekNumber - 1) * 7 + dayOfWeek)
    if (occurrence < periodStart) continue
    if (periodEnd && occurrence > periodEnd) break
    result.push({ date: formatDateOnly(occurrence), weekNumber })
  }
  return result
}
