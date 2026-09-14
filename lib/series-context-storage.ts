export const SERIES_CONTEXT_STORAGE_KEY = 'sched5.seriesContext.v1'

export type PersistedSeriesFaculty = {
  id: number
  name: string
}

export function loadPersistedSeriesContext(): Record<string, unknown> | null {
  if (typeof window === 'undefined') return null

  try {
    const raw = window.sessionStorage.getItem(SERIES_CONTEXT_STORAGE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null
  } catch {
    return null
  }
}

export function savePersistedSeriesContext(state: unknown): void {
  if (typeof window === 'undefined') return

  try {
    window.sessionStorage.setItem(SERIES_CONTEXT_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // The in-memory context remains usable when sessionStorage is unavailable.
  }
}

export function resetPersistedSeriesContext(faculty: PersistedSeriesFaculty): void {
  savePersistedSeriesContext({ faculty })
}

export function clearPersistedSeriesContext(): void {
  if (typeof window === 'undefined') return
  window.sessionStorage.removeItem(SERIES_CONTEXT_STORAGE_KEY)
}
