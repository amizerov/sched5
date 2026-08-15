export function normalizeTimetableCourse(value: unknown): number {
	const numeric = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10)
	if (!Number.isFinite(numeric)) return 1
	return Math.min(6, Math.max(1, Math.trunc(numeric)))
}

export function getTimetableCourseStorageKey(timetableId: number): string {
	return `sched5.timetable.${timetableId}.kurs.v1`
}

export function loadTimetableCourse(timetableId: number): number {
	if (typeof window === 'undefined') return 1

	try {
		return normalizeTimetableCourse(window.sessionStorage.getItem(getTimetableCourseStorageKey(timetableId)))
	} catch {
		return 1
	}
}

export function saveTimetableCourse(timetableId: number, course: unknown): void {
	if (typeof window === 'undefined') return

	try {
		window.sessionStorage.setItem(
			getTimetableCourseStorageKey(timetableId),
			String(normalizeTimetableCourse(course))
		)
	} catch {
		// The selection still works for the current page when storage is unavailable.
	}
}
