import type { MaxScheduleDay, MaxScheduleLesson, MaxStudentSchedule } from './types'

const MOSCOW_TIME_ZONE = 'Europe/Moscow'
const WEEKDAYS = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function getMoscowDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('ru-RU', {
    timeZone: MOSCOW_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(now)
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return isoDate(Number(values.year), Number(values.month), Number(values.day))
}

export function getWeekDates(today: string): string[] {
  const current = new Date(`${today}T00:00:00Z`)
  const mondayOffset = (current.getUTCDay() + 6) % 7
  current.setUTCDate(current.getUTCDate() - mondayOffset)

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(current)
    date.setUTCDate(current.getUTCDate() + index)
    return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
  })
}

function dayPresentation(date: string): Pick<MaxScheduleDay, 'weekday' | 'dateLabel'> {
  const value = new Date(`${date}T00:00:00Z`)
  return {
    weekday: WEEKDAYS[value.getUTCDay()],
    dateLabel: new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'long'
    }).format(value)
  }
}

function weekLabel(dates: string[]): string {
  const first = new Date(`${dates[0]}T00:00:00Z`)
  const last = new Date(`${dates[dates.length - 1]}T00:00:00Z`)
  const firstDay = first.getUTCDate()
  const lastDay = last.getUTCDate()
  const firstMonth = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', month: 'long' }).format(first)
  const lastMonth = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', month: 'long' }).format(last)
  return first.getUTCMonth() === last.getUTCMonth()
    ? `${firstDay}–${lastDay} ${lastMonth}`
    : `${firstDay} ${firstMonth} — ${lastDay} ${lastMonth}`
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

export function shiftIsoDate(value: string, days: number): string {
  const parsed = new Date(`${value}T00:00:00Z`)
  parsed.setUTCDate(parsed.getUTCDate() + days)
  return parsed.toISOString().slice(0, 10)
}

export function buildMaxStudentSchedule(
  selectedDate: string,
  lessons: MaxScheduleLesson[],
  actualToday = selectedDate
): MaxStudentSchedule {
  const dates = getWeekDates(selectedDate)
  const lessonsByDate = new Map<string, MaxScheduleLesson[]>()

  for (const lesson of lessons) {
    const current = lessonsByDate.get(lesson.date) ?? []
    current.push(lesson)
    lessonsByDate.set(lesson.date, current)
  }

  return {
    actualToday,
    selectedDate,
    weekLabel: weekLabel(dates),
    days: dates.map((date) => ({
      date,
      ...dayPresentation(date),
      isToday: date === actualToday,
      isSelected: date === selectedDate,
      lessons: (lessonsByDate.get(date) ?? []).sort((left, right) => (
        left.startTime.localeCompare(right.startTime) || left.id - right.id
      ))
    }))
  }
}
