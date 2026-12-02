export type SeriesPeriodLesson = {
  date: string
  isCancelled?: boolean | null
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
    throw new Error('Не удалось определить корректный допустимый период занятий серии.')
  }
  const invalid = activeLessonsOutsidePeriod(lessons, startDate, endDate)
  if (!invalid.length) return
  const dates = Array.from(new Set(invalid.map((lesson) => lesson.date))).sort()
  throw new Error(`Занятия выходят за допустимый период ${startDate}–${endDate}: ${dates.join(', ')}.`)
}
