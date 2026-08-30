export const ACADEMIC_HOUR_MINUTES = 45
export const BELL_BREAK_TOLERANCE_MINUTES = 5

export function academicHoursToMinutes(hours: unknown, fallbackHours = 2): number {
  const numericHours = Number(hours)
  const normalizedHours = Number.isFinite(numericHours) && numericHours > 0
    ? numericHours
    : fallbackHours
  return Math.max(5, Math.round((normalizedHours * ACADEMIC_HOUR_MINUTES) / 5) * 5)
}

export function durationToAcademicHours(durationMinutes: unknown): number {
  const minutes = Number(durationMinutes)
  if (!Number.isFinite(minutes) || minutes <= 0) return 0

  // Bell schemes may include a short break inside one displayed lesson block
  // (for example, 09:00-10:35 is still a two-academic-hour pair).
  // Normalize only that small bell-scheme difference; genuinely custom
  // durations keep their fractional academic-hour value.
  const exactHours = minutes / ACADEMIC_HOUR_MINUTES
  const nearestWholeHours = Math.round(exactHours)
  return nearestWholeHours > 0
    && Math.abs(minutes - nearestWholeHours * ACADEMIC_HOUR_MINUTES) <= BELL_BREAK_TOLERANCE_MINUTES
    ? nearestWholeHours
    : exactHours
}
