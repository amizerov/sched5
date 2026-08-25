export type ScheduleBoardAbsoluteInterval = {
  startTime: string
  endTime: string
}

export type ScheduleBoardTimeline = {
  startMinute: number
  endMinute: number
  durationMinutes: number
}

export type ScheduleBoardTimeGeometry = {
  topPercent: number
  heightPercent: number
}

export type ScheduleBoardLaneInterval = ScheduleBoardAbsoluteInterval & {
  scheduleId: number
}

export type ScheduleBoardLanePosition = {
  lane: number
  laneCount: number
}

export function scheduleBoardTimeToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? '').trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isInteger(hours) || hours < 0 || hours > 23 || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
    return null
  }
  return hours * 60 + minutes
}

export function buildScheduleBoardTimeline(
  guides: ScheduleBoardAbsoluteInterval[],
  events: ScheduleBoardAbsoluteInterval[]
): ScheduleBoardTimeline {
  const starts: number[] = []
  const ends: number[] = []
  for (const interval of [...guides, ...events]) {
    const startMinute = scheduleBoardTimeToMinutes(interval.startTime)
    const endMinute = scheduleBoardTimeToMinutes(interval.endTime)
    if (startMinute == null || endMinute == null || endMinute <= startMinute) continue
    starts.push(startMinute)
    ends.push(endMinute)
  }

  const rawStart = starts.length ? Math.min(...starts) : 8 * 60
  const rawEnd = ends.length ? Math.max(...ends) : 20 * 60
  const startMinute = Math.floor(rawStart / 15) * 15
  const endMinute = Math.max(startMinute + 60, Math.ceil(rawEnd / 15) * 15)
  return { startMinute, endMinute, durationMinutes: endMinute - startMinute }
}

export function scheduleBoardTimeGeometry(
  interval: ScheduleBoardAbsoluteInterval,
  timeline: ScheduleBoardTimeline
): ScheduleBoardTimeGeometry | null {
  const rawStart = scheduleBoardTimeToMinutes(interval.startTime)
  const rawEnd = scheduleBoardTimeToMinutes(interval.endTime)
  if (rawStart == null || rawEnd == null || rawEnd <= rawStart || timeline.durationMinutes <= 0) return null

  const startMinute = Math.max(timeline.startMinute, rawStart)
  const endMinute = Math.min(timeline.endMinute, rawEnd)
  if (endMinute <= startMinute) return null
  return {
    topPercent: ((startMinute - timeline.startMinute) / timeline.durationMinutes) * 100,
    heightPercent: ((endMinute - startMinute) / timeline.durationMinutes) * 100
  }
}

export function scheduleBoardIntervalsOverlap(
  left: ScheduleBoardAbsoluteInterval,
  right: ScheduleBoardAbsoluteInterval
): boolean {
  return left.startTime < right.endTime && right.startTime < left.endTime
}

/** Splits only connected overlap groups, so unrelated events keep the full column width. */
export function buildScheduleBoardLaneLayout(
  source: ScheduleBoardLaneInterval[]
): Map<number, ScheduleBoardLanePosition> {
  const events = [...source].sort((left, right) => (
    left.startTime.localeCompare(right.startTime)
    || left.endTime.localeCompare(right.endTime)
    || left.scheduleId - right.scheduleId
  ))
  const result = new Map<number, ScheduleBoardLanePosition>()
  let groupStart = 0

  while (groupStart < events.length) {
    let groupEnd = groupStart + 1
    let latestEnd = events[groupStart].endTime
    while (groupEnd < events.length && events[groupEnd].startTime < latestEnd) {
      if (events[groupEnd].endTime > latestEnd) latestEnd = events[groupEnd].endTime
      groupEnd += 1
    }

    const laneEnds: string[] = []
    const assigned: Array<{ scheduleId: number; lane: number }> = []
    for (const event of events.slice(groupStart, groupEnd)) {
      let lane = laneEnds.findIndex((endTime) => endTime <= event.startTime)
      if (lane < 0) lane = laneEnds.length
      laneEnds[lane] = event.endTime
      assigned.push({ scheduleId: event.scheduleId, lane })
    }
    for (const event of assigned) {
      result.set(event.scheduleId, { lane: event.lane, laneCount: laneEnds.length })
    }
    groupStart = groupEnd
  }

  return result
}
