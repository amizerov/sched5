export const OPEN_PAGE_HELP_EVENT = 'sched5:open-page-help'

export function openPageHelp(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(OPEN_PAGE_HELP_EVENT))
}
