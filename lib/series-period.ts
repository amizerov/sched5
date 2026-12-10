export type SeriesPeriodLesson = {
  date: string
  isCancelled?: boolean | null
}

/**
 * Counts whole academic weeks covered by an inclusive date range.
 * The project treats a partial first/last week as a calendar week, so
 * 01.09–04.01 is 126 inclusive days / 7 = 18 weeks.
 */
export function calculatePeriodWeeks(
  startDate: string | null | undefined,
  endDate: string | null | undefined
): number | null {
  const start = parsePeriodDate(startDate)
  const end = parsePeriodDate(endDate)
  if (!start || !end || end < start) return null

  const days = Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1
  return Math.ceil(days / 7)
}

export function findTemplateSlotOutsidePeriod(
  slots: Array<{ startWeek?: number | null; endWeek?: number | null }> | null | undefined,
  weeksCount: number
): { index: number; startWeek: number; endWeek: number } | null {
  for (const [index, slot] of (slots ?? []).entries()) {
    const startWeek = Number.isInteger(Number(slot.startWeek)) ? Number(slot.startWeek) : 1
    const endWeek = Number.isInteger(Number(slot.endWeek)) ? Number(slot.endWeek) : weeksCount
    if (startWeek < 1 || endWeek < startWeek || startWeek > weeksCount || endWeek > weeksCount) {
      return { index, startWeek, endWeek }
    }
  }
  return null
}

function parsePeriodDate(value: string | null | undefined): Date | null {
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

export function activeLessonsOutsidePeriod(
  lessons: SeriesPeriodLesson[],
  startDate: string | null | undefined,
  endDate: string | null | undefined
): SeriesPeriodLesson[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startDate ?? '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(endDate ?? ''))) return []
  return lessons.filter((lesson) => (
    !lesson.isCancelled
    && (!/^\d{4}-\d{2}-\d{2}$/.test(lesson.date) || lesson.date < startDate! || lesson.date > endDate!)
  ))
}

export function assertActiveLessonsInsidePeriod(
  lessons: SeriesPeriodLesson[],
  startDate: string | null | undefined,
  endDate: string | null | undefined
): void {
  if (!startDate || !endDate || startDate > endDate) {
    throw new Error('Не удалось определить корректный допустимый период занятия.')
  }
  const invalid = activeLessonsOutsidePeriod(lessons, startDate, endDate)
  if (!invalid.length) return
  const dates = Array.from(new Set(invalid.map((lesson) => lesson.date))).sort()
  throw new Error(`Занятия выходят за допустимый период ${startDate}–${endDate}: ${dates.join(', ')}.`)
}
