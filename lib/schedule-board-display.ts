import type { ScheduleBoardView } from '@/app/schedule/board/types'

export const SCHEDULE_BOARD_WEEK_COUNT = 24

type ScheduleBoardDisplay = {
  view: ScheduleBoardView
  week: number | null
  bellSchemaId: number | null
}

function displayKey(timetableId: number) {
  return `sched5.scheduleBoardDisplay.v1.${timetableId}`
}

export function loadScheduleBoardDisplay(timetableId: number): ScheduleBoardDisplay | null {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(displayKey(timetableId)) ?? 'null')
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null

    return {
      view: stored.view === 'rooms' || stored.view === 'teachers' ? stored.view : 'audiences',
      week: Number.isSafeInteger(stored.week) && stored.week >= 1 && stored.week <= SCHEDULE_BOARD_WEEK_COUNT
        ? stored.week
        : null,
      bellSchemaId: Number.isSafeInteger(stored.bellSchemaId) && stored.bellSchemaId > 0
        ? stored.bellSchemaId
        : null
    }
  } catch {
    return null
  }
}

export function saveScheduleBoardDisplay(timetableId: number, display: ScheduleBoardDisplay) {
  try {
    window.sessionStorage.setItem(displayKey(timetableId), JSON.stringify(display))
  } catch {
    // The board still works when browser storage is unavailable.
  }
}
