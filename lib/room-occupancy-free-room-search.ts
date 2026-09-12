import type { RoomOccupancyLesson } from '@/app/reports/room-occupancy/actions'

export type FreeRoomSearchWindow = {
  dayOfWeek: number
  startTime: string
  endTime: string
  weekParity: number
  startWeek: number | null
  endWeek: number | null
}

function timeMinutes(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return -1
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 ? hours * 60 + minutes : -1
}

function utcDateFromIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date : null
}

export function roomOccupancyDateDayOfWeek(value: string): number | null {
  const date = utcDateFromIso(value)
  if (!date) return null
  const sundayBasedDay = date.getUTCDay()
  return sundayBasedDay === 0 ? 7 : sundayBasedDay
}

export function roomOccupancyAcademicWeek(value: string, poolDateFrom: string | null): number | null {
  const date = utcDateFromIso(value)
  const firstPoolDate = poolDateFrom ? utcDateFromIso(poolDateFrom) : null
  if (!date || !firstPoolDate) return null
  const firstPoolMonday = new Date(firstPoolDate)
  firstPoolMonday.setUTCDate(firstPoolDate.getUTCDate() - ((firstPoolDate.getUTCDay() + 6) % 7))
  const week = Math.floor((date.getTime() - firstPoolMonday.getTime()) / (7 * 24 * 60 * 60 * 1000)) + 1
  return week > 0 ? week : null
}

export function roomOccupancyAcademicDate(week: number, dayOfWeek: number, poolDateFrom: string | null): string | null {
  const firstPoolDate = poolDateFrom ? utcDateFromIso(poolDateFrom) : null
  if (!firstPoolDate || !Number.isSafeInteger(week) || week < 1 || !Number.isSafeInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) return null
  const date = new Date(firstPoolDate)
  date.setUTCDate(firstPoolDate.getUTCDate() - ((firstPoolDate.getUTCDay() + 6) % 7) + (week - 1) * 7 + dayOfWeek - 1)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export function isValidFreeRoomSearchWindow(window: FreeRoomSearchWindow): boolean {
  const start = timeMinutes(window.startTime)
  const end = timeMinutes(window.endTime)
  return Number.isSafeInteger(window.dayOfWeek)
    && window.dayOfWeek >= 1
    && window.dayOfWeek <= 7
    && start >= 0
    && end > start
}

export function lessonConflictsWithSearchWindow(
  lesson: Pick<RoomOccupancyLesson, 'dayOfWeek' | 'startTime' | 'endTime' | 'weekParity' | 'startWeek' | 'endWeek'>,
  window: FreeRoomSearchWindow
): boolean {
  if (lesson.dayOfWeek !== window.dayOfWeek) return false
  const lessonStart = timeMinutes(lesson.startTime)
  const lessonEnd = timeMinutes(lesson.endTime)
  const searchStart = timeMinutes(window.startTime)
  const searchEnd = timeMinutes(window.endTime)
  if (lessonStart < 0 || lessonEnd <= lessonStart || searchStart < 0 || searchEnd <= searchStart) return false
  if (lessonStart >= searchEnd || lessonEnd <= searchStart) return false
  if (lesson.weekParity !== 0 && window.weekParity !== 0 && lesson.weekParity !== window.weekParity) return false
  const lessonStartWeek = lesson.startWeek ?? 1
  const lessonEndWeek = lesson.endWeek ?? 255
  const searchStartWeek = window.startWeek ?? 1
  const searchEndWeek = window.endWeek ?? 255
  return lessonStartWeek <= searchEndWeek && lessonEndWeek >= searchStartWeek
}
