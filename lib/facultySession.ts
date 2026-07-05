'use client'

import { Faculty } from '@/app/groups/actions'

// Ключи для localStorage
const FACULTY_KEY = 'selectedFaculty'
const FACULTY_ID_KEY = 'selectedFacultyId'

export const FACULTY_CHANGED_EVENT = 'sched5:faculty-changed'

export interface SelectedFaculty {
  id: number
  name: string
}

/**
 * Сохраняет выбранный факультет в localStorage
 */
export function saveFacultyToSession(faculty: Faculty): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem(FACULTY_KEY, faculty.Firm_Name)
    localStorage.setItem(FACULTY_ID_KEY, faculty.Nfirm.toString())
    window.dispatchEvent(new CustomEvent(FACULTY_CHANGED_EVENT, {
      detail: { id: faculty.Nfirm, name: faculty.Firm_Name }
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