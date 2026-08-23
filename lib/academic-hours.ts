export const ACADEMIC_HOUR_MINUTES = 45

export function academicHoursToMinutes(hours: unknown, fallbackHours = 2): number {
  const numericHours = Number(hours)
  const normalizedHours = Number.isFinite(numericHours) && numericHours > 0
    ? numericHours
    : fallbackHours
  return Math.max(5, Math.round((normalizedHours * ACADEMIC_HOUR_MINUTES) / 5) * 5)
}

export function durationToAcademicHours(durationMinutes: unknown): number {
  const minutes = Number(durationMinutes)
  return Number.isFinite(minutes) && minutes > 0 ? minutes / ACADEMIC_HOUR_MINUTES : 0
}
