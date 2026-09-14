'use client'

import type { Faculty } from '@/app/groups/actions'
import { resetActiveScheduleContext } from '@/lib/active-schedule-context'

// Ключи для localStorage
const FACULTY_KEY = 'selectedFaculty'
const FACULTY_ID_KEY = 'selectedFacultyId'

export const FACULTY_CHANGED_EVENT = 'sched5:faculty-changed'

export interface SelectedFaculty {
  id: number
  name: string
}

export interface FacultyChangedEventDetail extends SelectedFaculty {
  previousId: number | null
  didChange: boolean
}

/**
 * Сохраняет выбранный факультет в localStorage
 */
export function saveFacultyToSession(faculty: Faculty): void {
  if (typeof window !== 'undefined') {
    const previousFaculty = loadFacultyFromSession()
    const nextFaculty: SelectedFaculty = { id: faculty.Nfirm, name: faculty.Firm_Name }
    const didChange = previousFaculty !== null && previousFaculty.id !== nextFaculty.id

    localStorage.setItem(FACULTY_KEY, faculty.Firm_Name)
    localStorage.setItem(FACULTY_ID_KEY, faculty.Nfirm.toString())

    if (didChange) {
      resetActiveScheduleContext(nextFaculty)
    }

    window.dispatchEvent(new CustomEvent(FACULTY_CHANGED_EVENT, {
      detail: {
        ...nextFaculty,
        previousId: previousFaculty?.id ?? null,
        didChange
      } satisfies FacultyChangedEventDetail
    }))
  }
}

/**
 * Загружает выбранный факультет из localStorage
 */
export function loadFacultyFromSession(): SelectedFaculty | null {
  if (typeof window === 'undefined') {
    return null
  }

  const name = localStorage.getItem(FACULTY_KEY)
  const idStr = localStorage.getItem(FACULTY_ID_KEY)

  if (name && idStr) {
    const id = parseInt(idStr)
    if (!isNaN(id)) {
      return { id, name }
    }
  }

  return null
}

/**
 * Очищает данные о выбранном факультете
 */
export function clearFacultyFromSession(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem(FACULTY_KEY)
    localStorage.removeItem(FACULTY_ID_KEY)
    resetActiveScheduleContext(null)
    window.dispatchEvent(new CustomEvent(FACULTY_CHANGED_EVENT, { detail: null }))
  }
}

/**
 * Проверяет, выбран ли факультет
 */
export function hasFacultyInSession(): boolean {
  return loadFacultyFromSession() !== null
}

/**
 * Хук для работы с факультетом в сессии
 */
export function useFacultySession() {
  const save = saveFacultyToSession
  const load = loadFacultyFromSession
  const clear = clearFacultyFromSession
  const hasSelected = hasFacultyInSession

  return {
    save,
    load,
    clear,
    hasSelected
  }
}
