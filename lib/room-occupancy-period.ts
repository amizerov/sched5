export type OccupancyWeekLesson = {
  weekParity: number
  startWeek: number | null
  endWeek: number | null
}

function parseDateOnly(value: string | null | undefined): Date | null {
  const match = String(value ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return Number.isNaN(date.getTime()) ? null : date
}

function dateOnly(date: Date): string {
  return [date.getUTCFullYear(), String(date.getUTCMonth() + 1).padStart(2, '0'), String(date.getUTCDate()).padStart(2, '0')].join('-')
}

export function occupancyWeekStart(value: string | Date): string {
  const date = value instanceof Date
    ? new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()))
    : parseDateOnly(value)
  if (!date) return ''
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() - day + 1)
  return dateOnly(date)
}

export function defaultOccupancyWeek(dateFrom: string | null, dateTo: string | null, now = new Date()): string {
  const from = parseDateOnly(dateFrom)
  const to = parseDateOnly(dateTo)
  const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
  const selected = from && today < from ? from : to && today > to ? to : today
  return occupancyWeekStart(selected)
}

export function occupancyWeekNumber(weekStartValue: string, poolDateFrom: string | null): number | null {
  const weekStart = parseDateOnly(weekStartValue)
  const firstPoolMonday = parseDateOnly(occupancyWeekStart(poolDateFrom ?? ''))
  if (!weekStart || !firstPoolMonday) return null
  const week = Math.floor((weekStart.getTime() - firstPoolMonday.getTime()) / 604_800_000) + 1
  return week > 0 ? week : null
}

export function occupancyWeekStartForNumber(weekNumber: number, poolDateFrom: string | null): string {
  if (!Number.isInteger(weekNumber) || weekNumber < 1) return ''
  const firstPoolMonday = parseDateOnly(occupancyWeekStart(poolDateFrom ?? ''))
  if (!firstPoolMonday) return ''
  firstPoolMonday.setUTCDate(firstPoolMonday.getUTCDate() + (weekNumber - 1) * 7)
  return dateOnly(firstPoolMonday)
}

export function occupancyDayOfWeek(value: string): number | null {
  const date = parseDateOnly(value)
  if (!date) return null
  return date.getUTCDay() || 7
}

export function lessonOccursInOccupancyWeek(
  lesson: OccupancyWeekLesson,
  weekStartValue: string,
  poolDateFrom: string | null
): boolean {
  const week = occupancyWeekNumber(weekStartValue, poolDateFrom)
  if (week == null) return true
  if (lesson.startWeek != null && week < lesson.startWeek) return false
  if (lesson.endWeek != null && week > lesson.endWeek) return false
  if (lesson.weekParity === 1 && week % 2 !== 1) return false
  if (lesson.weekParity === 2 && week % 2 !== 0) return false
  return true
}

export function occupancyPoolLabel(pool: { name: string; academicYear: number; period: number }): string {
  const semester = pool.period === 1 ? '1 семестр' : pool.period === 2 ? '2 семестр' : `период ${pool.period}`
  return `${pool.name} · ${pool.academicYear}/${pool.academicYear + 1} · ${semester}`
}
