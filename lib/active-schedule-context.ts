import { resetScheduleWorkspaceHref } from '@/lib/schedule-workspace'
import {
  clearPersistedSeriesContext,
  resetPersistedSeriesContext,
  type PersistedSeriesFaculty
} from '@/lib/series-context-storage'

export function resetActiveScheduleContext(faculty: PersistedSeriesFaculty | null): void {
  if (faculty) resetPersistedSeriesContext(faculty)
  else clearPersistedSeriesContext()
  resetScheduleWorkspaceHref()
}
