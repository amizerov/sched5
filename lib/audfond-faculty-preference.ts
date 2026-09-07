'use client'

import type { SelectedFaculty } from '@/lib/facultySession'

export const AUDFOND_FACULTY_PREFERENCE_KEY = 'sched5.audfond.faculty.v1'

export type AudfondFacultyPreference =
  | { mode: 'all' }
  | { mode: 'faculty'; faculty: SelectedFaculty }

export function loadAudfondFacultyPreference(): AudfondFacultyPreference | null {
  if (typeof window === 'undefined') return null

  try {
    const rawValue = window.localStorage.getItem(AUDFOND_FACULTY_PREFERENCE_KEY)
    if (!rawValue) return null

    const parsed = JSON.parse(rawValue) as Partial<AudfondFacultyPreference>
    if (parsed.mode === 'all') return { mode: 'all' }

    if (parsed.mode === 'faculty' && parsed.faculty) {
      const id = Number(parsed.faculty.id)
      const name = String(parsed.faculty.name ?? '').trim()
      if (Number.isFinite(id) && id > 0 && name) {
        return { mode: 'faculty', faculty: { id, name } }
      }
    }
  } catch {
    return null
  }

  return null
}

export function saveAudfondFacultyPreference(faculty: SelectedFaculty): void {
  if (typeof window === 'undefined') return

  window.localStorage.setItem(AUDFOND_FACULTY_PREFERENCE_KEY, JSON.stringify({
    mode: 'faculty',
    faculty
  } satisfies AudfondFacultyPreference))
}

export function saveAudfondAllFacultiesPreference(): void {
  if (typeof window === 'undefined') return

  window.localStorage.setItem(AUDFOND_FACULTY_PREFERENCE_KEY, JSON.stringify({
    mode: 'all'
  } satisfies AudfondFacultyPreference))
}

export function resolveAudfondFaculty(scheduleFaculty: SelectedFaculty | null): SelectedFaculty | null {
  const preference = loadAudfondFacultyPreference()
  if (!preference) return scheduleFaculty
  return preference.mode === 'faculty' ? preference.faculty : null
}
