export const SCHEDULE_WORKSPACE_STORAGE_KEY = 'sched5.scheduleWorkspace.v1'
export const SCHEDULE_WORKSPACE_CHANGED_EVENT = 'sched5:schedule-workspace-changed'
export const DEFAULT_SCHEDULE_WORKSPACE_HREF = '/schedule/timetable'

export function isScheduleWorkspaceHref(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048) return false
  if (!value.startsWith('/schedule/') || value.startsWith('//')) return false

  try {
    const parsed = new URL(value, 'https://sched5.local')
    if (parsed.origin !== 'https://sched5.local') return false
    return parsed.pathname.startsWith('/schedule/')
      && parsed.pathname !== '/schedule/board'
      && !parsed.pathname.startsWith('/schedule/board/')
  } catch {
    return false
  }
}

export function loadScheduleWorkspaceHref(): string {
  if (typeof window === 'undefined') return DEFAULT_SCHEDULE_WORKSPACE_HREF
  try {
    const stored = window.sessionStorage.getItem(SCHEDULE_WORKSPACE_STORAGE_KEY)
    return isScheduleWorkspaceHref(stored) ? stored : DEFAULT_SCHEDULE_WORKSPACE_HREF
  } catch {
    return DEFAULT_SCHEDULE_WORKSPACE_HREF
  }
}

export function saveScheduleWorkspaceHref(href: string): void {
  if (typeof window === 'undefined' || !isScheduleWorkspaceHref(href)) return
  try {
    window.sessionStorage.setItem(SCHEDULE_WORKSPACE_STORAGE_KEY, href)
    window.dispatchEvent(new CustomEvent(SCHEDULE_WORKSPACE_CHANGED_EVENT, { detail: href }))
  } catch {
    // Navigation remains usable with the default route when storage is unavailable.
  }
}

export function resetScheduleWorkspaceHref(): void {
  saveScheduleWorkspaceHref(DEFAULT_SCHEDULE_WORKSPACE_HREF)
}
