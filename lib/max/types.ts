export type MaxScheduleLesson = {
  id: number
  date: string
  startTime: string
  endTime: string
  subject: string
  classType: string
  teachers: string[]
  room: string | null
}

export type MaxScheduleDay = {
  date: string
  weekday: string
  dateLabel: string
  isToday: boolean
  isSelected: boolean
  lessons: MaxScheduleLesson[]
}

export type MaxStudentSchedule = {
  actualToday: string
  selectedDate: string
  weekLabel: string
  days: MaxScheduleDay[]
}
