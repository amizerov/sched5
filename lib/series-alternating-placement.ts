export interface RegularWeekPattern {
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric >= 1 ? Math.trunc(numeric) : fallback
}

function normalizeSkipWeeks(value: unknown): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric >= 0 ? Math.trunc(numeric) : 0
}

export function weekPatternsOverlap(
  left: RegularWeekPattern,
  right: RegularWeekPattern,
  semesterWeeks: number
): boolean {
  const normalizedSemesterWeeks = normalizePositiveInteger(semesterWeeks, 1)
  const leftStart = normalizePositiveInteger(left.startWeek, 1)
  const rightStart = normalizePositiveInteger(right.startWeek, 1)
  const leftEnd = Math.min(normalizePositiveInteger(left.endWeek, normalizedSemesterWeeks), normalizedSemesterWeeks)
  const rightEnd = Math.min(normalizePositiveInteger(right.endWeek, normalizedSemesterWeeks), normalizedSemesterWeeks)
  const firstWeek = Math.max(leftStart, rightStart)
  const lastWeek = Math.min(leftEnd, rightEnd)

  for (let week = firstWeek; week <= lastWeek; week += 1) {
    const leftActive = (week - leftStart) % (normalizeSkipWeeks(left.skipWeeks) + 1) === 0
    const rightActive = (week - rightStart) % (normalizeSkipWeeks(right.skipWeeks) + 1) === 0
    if (leftActive && rightActive) return true
  }

  return false
}

export function findAlternatingStartWeek(
  busyPatterns: RegularWeekPattern[],
  semesterWeeks: number,
  candidateSkipWeeks: number
): number | null {
  if (normalizeSkipWeeks(candidateSkipWeeks) !== 1 || busyPatterns.length === 0) return null

  const normalizedSemesterWeeks = normalizePositiveInteger(semesterWeeks, 1)
  for (const busyPattern of busyPatterns) {
    if (normalizeSkipWeeks(busyPattern.skipWeeks) !== 1) continue

    const suggestedStartWeek = normalizePositiveInteger(busyPattern.startWeek, 1) + 1
    if (suggestedStartWeek > normalizedSemesterWeeks) continue

    const candidate = {
      startWeek: suggestedStartWeek,
      endWeek: normalizedSemesterWeeks,
      skipWeeks: 1
    }
    if (busyPatterns.every((pattern) => !weekPatternsOverlap(candidate, pattern, normalizedSemesterWeeks))) {
      return suggestedStartWeek
    }
  }

  return null
}
