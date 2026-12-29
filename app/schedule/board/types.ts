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

export type ScheduleBoardBellSchema = {
  id: number
  name: string
  description: string | null
  isDefault: boolean
}

export type ScheduleBoardAudience = {
  id: number
  name: string
  studentCount: number
  audienceType?: string
  courseNo?: number
  subgroupParentName?: string
}

export type ScheduleBoardStudyGroup = {
  id: number
  isLocal?: boolean
  courseNo?: number
  name: string
  studentCount: number
  /** Root compositions whose recursive structure contains this study group. */
  audienceIds: number[]
}

export type ScheduleBoardContextFilter = {
  educationLevelId: number | null
  educationFormId: number | null
  courseNo: number | null
  educPlanId: number | null
}

export type ScheduleBoardContextOption = {
  id: number
  name: string
}

export type ScheduleBoardAudienceContext = {
  audienceId: number
  educationLevelId: number | null
  educationLevelName: string | null
  educationFormId: number | null
  educationFormName: string | null
  courseNo: number | null
  educPlanId: number | null
  educPlanName: string | null
}

export type ScheduleBoardTeacher = {
  id: number
  name: string
}

export type ScheduleBoardScheduleRef = {
  id: number
  rowVersion: string
  lessonDate: string
}

export type ScheduleBoardView = 'audiences' | 'rooms' | 'teachers'

export type ScheduleBoardMoveAlternative = {
  kind: 'time' | 'room'
  label: string
  dayOfWeek?: number
  pairNumber?: number
  startTime?: string
  endTime?: string
  roomId?: number
  roomName?: string
}

export type ScheduleBoardMovePreview = {
  allowed: boolean
  message: string
  hasCapacityWarning?: boolean
  alternatives: ScheduleBoardMoveAlternative[]
}

export type ScheduleBoardEvent = {
  scheduleId: number
  scheduleRefs: ScheduleBoardScheduleRef[]
  seriesId: number
  seriesSlotId: number | null
  subjectName: string
  lessonType: string
  teacherName: string | null
  teachers: ScheduleBoardTeacher[]
  dayOfWeek: number
  pairNumber: number | null
  startTime: string
  endTime: string
  roomId: number | null
  roomName: string | null
  startWeek: number | null
  endWeek: number | null
  skipWeeks: number
  weekParity: number
  audienceId: number
  audiences: ScheduleBoardAudience[]
  studyGroups: ScheduleBoardStudyGroup[]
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
  bellSchemas: ScheduleBoardBellSchema[]
  selectedBellSchemaId: number | null
  timeSlots: ScheduleBoardTimeSlot[]
  audiences: ScheduleBoardAudience[]
  studyGroups: ScheduleBoardStudyGroup[]
  audienceContexts: ScheduleBoardAudienceContext[]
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
  bellSchemaId?: number | null
  educPlanId?: number | null
  academicYearStart?: number | null
  course?: number | null
  timetableName?: string | null
  facultyName?: string | null
}
