export type WorkingTimetableCandidate = {
  isWorking: boolean
}

export type WorkingTimetableResolution<T extends WorkingTimetableCandidate> =
  | { state: 'ready'; timetable: T }
  | { state: 'no-timetables'; timetable: null }
  | { state: 'no-working'; timetable: null }

export function resolveReportWorkingTimetable<T extends WorkingTimetableCandidate>(
  timetables: T[]
): WorkingTimetableResolution<T> {
  const timetable = timetables.find((item) => item.isWorking) ?? null
  if (timetable) return { state: 'ready', timetable }
  return timetables.length
    ? { state: 'no-working', timetable: null }
    : { state: 'no-timetables', timetable: null }
}
