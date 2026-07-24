import type { ScheduleBoardUnassignedItem } from '@/lib/schedule-board-unassigned'

export type ScheduleBoardPeriod = {
  academicYear: string
  semester: 1 | 2
}

export type ScheduleBoardTimeSlot = {
  pairNumber: number
  startTime: string
  endTime: string
}

export type ScheduleBoardAudience = {
  id: number
  name: string
  studentCount: number
}

export type ScheduleBoardEvent = {
  scheduleId: number
  seriesId: number
  subjectName: string
  lessonType: string
  teacherName: string | null
  dayOfWeek: number
  pairNumber: number
  startTime: string
  endTime: string
  roomName: string | null
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number
  audienceId: number
  occurrenceCount: number
  firstLessonDate: string | null
  lastLessonDate: string | null
  isManualOverride: boolean
  manualOverrideMask: number
  lockMask: number
}

export type ScheduleBoardData = {
  selectedAcademicYear: string | null
  selectedSemester: 1 | 2 | null
  periods: ScheduleBoardPeriod[]
  timeSlots: ScheduleBoardTimeSlot[]
  audiences: ScheduleBoardAudience[]
  events: ScheduleBoardEvent[]
  unassignedItems: ScheduleBoardUnassignedItem[]
  unassignedContextAvailable: boolean
  unassignedError: string | null
}

export type ScheduleBoardFilters = {
  facultyId: number
  timetableId: number
  academicYear?: string | null
  semester?: 1 | 2 | null
  week?: number | null
  educPlanId?: number | null
  academicYearStart?: number | null
  course?: number | null
  timetableName?: string | null
  facultyName?: string | null
}
