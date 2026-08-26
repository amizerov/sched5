import { resetScheduleWorkspaceHref } from '@/lib/schedule-workspace'
import {
  resetPersistedSeriesContext,
  type PersistedSeriesFaculty
} from '@/lib/series-context-storage'

export function resetActiveScheduleContext(faculty: PersistedSeriesFaculty): void {
  resetPersistedSeriesContext(faculty)
  resetScheduleWorkspaceHref()
}
