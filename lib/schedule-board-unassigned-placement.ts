export type ScheduleBoardUnassignedOccurrence = {
  occurrenceNo: number
  lessonDate: string
  startDt: string
  endDt: string
}

export type ScheduleBoardUnassignedOccurrenceInput = {
  startDate: string
  endDate?: string | null
  weeksCount: number
  startWeek?: number | null
  skipWeeks?: number | null
  dayOfWeek: number
  startTime: string
  endTime: string
}

function dateOnly(value: string): Date | null {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

function formatDateOnly(value: Date): string {
  return [
    value.getFullYear(),
    String(value.getMonth() + 1).padStart(2, '0'),
    String(value.getDate()).padStart(2, '0')
  ].join('-')
}

function normalizedPositiveInteger(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback
}

function normalizedSkipWeeks(value: unknown): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.min(4, Math.trunc(parsed)) : 0
}

export function buildScheduleBoardUnassignedOccurrences(
  input: ScheduleBoardUnassignedOccurrenceInput
): ScheduleBoardUnassignedOccurrence[] {
  const periodStart = dateOnly(input.startDate)
  const periodEnd = input.endDate ? dateOnly(input.endDate) : null
  const weeksCount = normalizedPositiveInteger(input.weeksCount, 0)
  const startWeek = Math.min(weeksCount, normalizedPositiveInteger(input.startWeek, 1))
  const skipWeeks = normalizedSkipWeeks(input.skipWeeks)
  const dayOfWeek = Number(input.dayOfWeek)
  const startTime = String(input.startTime ?? '').trim()
  const endTime = String(input.endTime ?? '').trim()

  if (
    !periodStart
    || weeksCount <= 0
    || !Number.isInteger(dayOfWeek)
    || dayOfWeek < 0
    || dayOfWeek > 5
    || !/^\d{2}:\d{2}$/.test(startTime)
    || !/^\d{2}:\d{2}$/.test(endTime)
    || endTime <= startTime
  ) {
    return []
  }

  const firstMonday = new Date(periodStart)
  while (firstMonday.getDay() !== 1) {
    firstMonday.setDate(firstMonday.getDate() + 1)
  }

  const occurrences: ScheduleBoardUnassignedOccurrence[] = []
  for (let weekNumber = startWeek; weekNumber <= weeksCount; weekNumber += skipWeeks + 1) {
    const lessonDate = new Date(firstMonday)
    lessonDate.setDate(firstMonday.getDate() + ((weekNumber - 1) * 7) + dayOfWeek)
    if (periodEnd && lessonDate > periodEnd) break
    const date = formatDateOnly(lessonDate)
    occurrences.push({
      occurrenceNo: weekNumber,
      lessonDate: date,
      startDt: `${date}T${startTime}:00`,
      endDt: `${date}T${endTime}:00`
    })
  }

  return occurrences
}
