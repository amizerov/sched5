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
  groupIds: number[]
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
      row.classTypeName,
      row.groupIds.slice().sort((a, b) => a - b).join(',')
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
      groupIds: row.groupIds.slice(),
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

export type PrintableReportGroup = {
  id: number
  name: string
  studentCount: number | null
}

export type PrintableMatrixCell = {
  colSpan: number
  events: PrintableScheduleEvent[]
}

export function buildPrintableMatrixCells(
  groups: PrintableReportGroup[],
  events: PrintableScheduleEvent[]
): PrintableMatrixCell[] {
  const result: PrintableMatrixCell[] = []
  let previousSignature: string | null = null

  for (const group of groups) {
    const cellEvents = events
      .filter((event) => event.groupIds.includes(group.id))
      .sort((left, right) => left.seriesId - right.seriesId || left.firstDate.localeCompare(right.firstDate))
    const signature = cellEvents.map((event) => [
      event.seriesId, event.startTime, event.endTime, event.roomName,
      event.teacherNames, event.audienceNames, event.firstDate, event.lastDate
    ].join('\u001e')).join('\u001d')
    const previous = result[result.length - 1]
    if (previous && signature && signature === previousSignature) {
      previous.colSpan += 1
    } else {
      result.push({ colSpan: 1, events: cellEvents })
    }
    previousSignature = signature
  }
  return result
}
