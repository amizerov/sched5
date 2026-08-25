export type PrintableScheduleSourceRow = {
  scheduleId: number
  seriesId: number
  seriesName: string
  classTypeName: string
  dayOfWeek: number
  startTime: string
  endTime: string
  lessonDate: string
  roomName: string
  audienceNames: string
  teacherNames: string
}

export type PrintableScheduleEvent = Omit<PrintableScheduleSourceRow, 'scheduleId' | 'lessonDate'> & {
  scheduleIds: number[]
  firstDate: string
  lastDate: string
  occurrenceCount: number
}

export function buildPrintableScheduleEvents(rows: PrintableScheduleSourceRow[]): PrintableScheduleEvent[] {
  const grouped = new Map<string, PrintableScheduleEvent>()

  for (const row of rows) {
    if (row.dayOfWeek < 0 || row.dayOfWeek > 5 || !row.startTime || !row.endTime) continue
    const key = [
      row.seriesId,
      row.dayOfWeek,
      row.startTime,
      row.endTime,
      row.roomName,
      row.audienceNames,
      row.teacherNames,
      row.classTypeName
    ].join('\u001f')
    const existing = grouped.get(key)
    if (existing) {
      existing.scheduleIds.push(row.scheduleId)
      existing.occurrenceCount += 1
      if (row.lessonDate < existing.firstDate) existing.firstDate = row.lessonDate
      if (row.lessonDate > existing.lastDate) existing.lastDate = row.lessonDate
      continue
    }

    grouped.set(key, {
      seriesId: row.seriesId,
      seriesName: row.seriesName,
      classTypeName: row.classTypeName,
      dayOfWeek: row.dayOfWeek,
      startTime: row.startTime,
      endTime: row.endTime,
      roomName: row.roomName,
      audienceNames: row.audienceNames,
      teacherNames: row.teacherNames,
      scheduleIds: [row.scheduleId],
      firstDate: row.lessonDate,
      lastDate: row.lessonDate,
      occurrenceCount: 1
    })
  }

  return Array.from(grouped.values()).sort((left, right) =>
    left.startTime.localeCompare(right.startTime)
      || left.endTime.localeCompare(right.endTime)
      || left.dayOfWeek - right.dayOfWeek
      || left.seriesName.localeCompare(right.seriesName, 'ru')
  )
}
