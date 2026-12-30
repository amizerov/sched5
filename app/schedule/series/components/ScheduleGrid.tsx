'use client'

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import type { SelectedPlacement } from '@/lib/series-placement-projection'
import { compactTeacherName } from '@/lib/teacher-display-name'
import { absoluteIntervalsOverlap, createAbsolutePlacementFromGuide, resolvePairForInterval, snapIntervalToBellBoundary, snapMinuteToBellBoundary, type AbsolutePlacementInput } from '@/lib/series-placement-state'

export interface ScheduleSlot {
  id?: number | null
  day: number
  slot: number
  isSelected: boolean
  startTime?: string
  endTime?: string
  auditoriya?: string
  roomId?: number | null
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
  comment?: string
}

export interface TimeSlot { paraNumId?: number; number?: number; startTime: string; endTime: string }
export interface TeacherBusySlot { sourceSlotId: number; prepodId: number; day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; seriesId: number; seriesName: string; startWeek?: number | null; endWeek?: number | null; skipWeeks?: number | null }
export interface RoomBusySlot { sourceSlotId: number; roomId: number; roomName: string; roomNumber: string; day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; seriesId: number; seriesName: string }
export interface StudentBusyConflict { studentId: number; studentName: string; seriesId: number; seriesName: string; audienceId: number; audienceName: string }
export interface StudentBusySlot { sourceSlotId: number; seriesId: number; seriesName: string; day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; busyStudentCount: number; selectedStudentCount: number; conflictingSeriesCount: number; conflictingAudienceCount: number; hasDirectMatch: boolean; busyViaParentGroup: boolean; busyViaStream: boolean; conflicts: StudentBusyConflict[] }
export type ConflictKind = 'teacher' | 'room' | 'students'
export type ScheduleGridConflictReference = { seriesId: number; sourceSlotId: number; kinds: ConflictKind[] }

interface ScheduleGridProps {
  selectedPlacements: SelectedPlacement[]
  teacherNames: string[]
  timeSlots: TimeSlot[]
  selectedBellSchemaId: number | null
  showBellGuides?: boolean
  teacherBusySlots?: TeacherBusySlot[]
  roomBusySlots?: RoomBusySlot[]
  studentBusySlots?: StudentBusySlot[]
  semesterWeeks: number
  candidateSkipWeeks: number
  defaultLessonDurationMinutes?: number
  onDeletePlacement: (identity: string) => void
  onEditPlacement: (identity: string) => void
  onCreatePlacement: (input: AbsolutePlacementInput) => void
  onMovePlacement: (identity: string, day: number, startTime: string, endTime: string) => void
  onResizePlacement: (identity: string, startTime: string, endTime: string) => void
  onBlockedPlacement?: () => void
  onOpenConflictContext?: (references: ScheduleGridConflictReference[]) => void
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const FALLBACK_START_MINUTES = 8 * 60
const FALLBACK_END_MINUTES = 20 * 60
const TIME_COLUMN_WIDTH = 48
type BusyKind = 'teacher' | 'room' | 'students'
type BusyBlock = { day: number; startTime: string; endTime: string; kinds: Set<BusyKind>; labels: Set<string>; blocksPlacement: boolean; references: Map<string, { seriesId: number; sourceSlotId: number; kinds: Set<BusyKind> }> }
type Preview = { identity: string; day: number; startTime: string; endTime: string; blocked: boolean }
type Interaction = {
  identity: string
  mode: 'move' | 'resize-start' | 'resize-end'
  durationMinutes: number
  pointerOffsetMinutes: number
  pointerStartX: number
  pointerStartY: number
  origin: Preview
  active: boolean
}

const DRAG_THRESHOLD_PX = 4
const BELL_SNAP_THRESHOLD_MINUTES = 5

function busyKindLabels(kinds: Set<BusyKind>, studentSlots: StudentBusySlot[]): string[] {
  const studentCount = studentSlots.reduce((maximum, slot) => Math.max(maximum, slot.busyStudentCount), 0)
  const audienceLabels = [
    studentSlots.some((slot) => slot.busyViaParentGroup) ? 'занятие группы' : '',
    studentSlots.some((slot) => slot.busyViaStream) ? 'занятие потока' : ''
  ].filter(Boolean)

  return [
    kinds.has('teacher') ? 'Преподаватель занят' : '',
    kinds.has('room') ? 'Аудитория занята' : '',
    kinds.has('students') ? [`Студенты заняты${studentCount > 0 ? `: ${studentCount}` : ''}`, ...audienceLabels].join(' · ') : ''
  ].filter(Boolean)
}

const BUSY_KIND_COLORS: Record<BusyKind, { background: string; border: string }> = {
  teacher: { background: '#fff0ee', border: '#efaaa3' },
  room: { background: '#fff7e7', border: '#efbf73' },
  students: { background: '#f6f2ff', border: '#b9a8df' }
}

function busyBlockStyle(kinds: Set<BusyKind>): { background: string; borderColor: string } {
  const activeKinds = (['teacher', 'room', 'students'] as BusyKind[]).filter((kind) => kinds.has(kind))
  if (activeKinds.length <= 1) {
    const color = BUSY_KIND_COLORS[activeKinds[0] ?? 'room']
    return { background: color.background, borderColor: color.border }
  }
  const stops = activeKinds.flatMap((kind, index) => {
    const start = (index / activeKinds.length) * 100
    const end = ((index + 1) / activeKinds.length) * 100
    const color = BUSY_KIND_COLORS[kind].background
    return [`${color} ${start}%`, `${color} ${end}%`]
  })
  return {
    background: `linear-gradient(135deg, ${stops.join(', ')})`,
    borderColor: '#cbd5e1'
  }
}

function timeToMinutes(value: string | undefined, fallback: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? ''))
  if (!match) return fallback
  const hours = Number(match[1])
  const minutes = Number(match[2])
  return Number.isInteger(hours) && Number.isInteger(minutes) && hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59
    ? hours * 60 + minutes
    : fallback
}

function minutesToTime(value: number): string {
  const bounded = Math.max(0, Math.min(23 * 60 + 59, Math.round(value)))
  return `${String(Math.floor(bounded / 60)).padStart(2, '0')}:${String(bounded % 60).padStart(2, '0')}`
}

function intervalsOverlap(leftStart: string, leftEnd: string, rightStart?: string, rightEnd?: string): boolean {
  if (!rightStart || !rightEnd) return false
  return absoluteIntervalsOverlap(leftStart, leftEnd, rightStart, rightEnd)
}

function formatWeekPattern(slot: Pick<ScheduleSlot, 'startWeek' | 'endWeek' | 'skipWeeks'>): string {
  const start = slot.startWeek ?? 1
  const end = slot.endWeek
  const range = end && end !== start ? `${start}–${end} нед.` : `с ${start} нед.`
  if (slot.skipWeeks === 1) return `${range}, через неделю`
  if (slot.skipWeeks && slot.skipWeeks > 1) return `${range}, раз в ${slot.skipWeeks + 1} нед.`
  return `${range}, каждую неделю`
}

type TimelineScale = { startMinutes: number; endMinutes: number; durationMinutes: number }

function resolveTimelineScale(timeSlots: TimeSlot[]): TimelineScale {
  const intervals = timeSlots
    .map((slot) => ({
      startMinutes: timeToMinutes(slot.startTime, -1),
      endMinutes: timeToMinutes(slot.endTime, -1)
    }))
    .filter((slot) => slot.startMinutes >= 0 && slot.endMinutes > slot.startMinutes)
  if (intervals.length === 0) {
    return {
      startMinutes: FALLBACK_START_MINUTES,
      endMinutes: FALLBACK_END_MINUTES,
      durationMinutes: FALLBACK_END_MINUTES - FALLBACK_START_MINUTES
    }
  }
  const startMinutes = Math.min(...intervals.map((slot) => slot.startMinutes))
  const endMinutes = Math.max(...intervals.map((slot) => slot.endMinutes))
  return { startMinutes, endMinutes, durationMinutes: endMinutes - startMinutes }
}

function timeGeometry(startTime: string, endTime: string, scale: TimelineScale): { top: number; height: number } | null {
  const startMinutes = timeToMinutes(startTime, scale.startMinutes)
  const endMinutes = Math.max(startMinutes + 1, timeToMinutes(endTime, startMinutes + 1))
  const visibleStart = Math.max(scale.startMinutes, startMinutes)
  const visibleEnd = Math.min(scale.endMinutes, endMinutes)
  if (visibleEnd <= visibleStart) return null
  const top = ((visibleStart - scale.startMinutes) / scale.durationMinutes) * 100
  const height = ((visibleEnd - visibleStart) / scale.durationMinutes) * 100
  return { top, height: Math.max(0.4, Math.min(height, 100 - top)) }
}

export default function ScheduleGrid({ selectedPlacements, teacherNames, timeSlots, selectedBellSchemaId, showBellGuides = true, teacherBusySlots = [], roomBusySlots = [], studentBusySlots = [], defaultLessonDurationMinutes = 90, onDeletePlacement, onEditPlacement, onCreatePlacement, onMovePlacement, onResizePlacement, onBlockedPlacement, onOpenConflictContext }: ScheduleGridProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const interactionRef = useRef<Interaction | null>(null)
  const previewRef = useRef<Preview | null>(null)
  const suppressClickRef = useRef(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const timelineScale = useMemo(() => resolveTimelineScale(timeSlots), [timeSlots])
  const boundaryTimes = useMemo(() => {
    const allBoundaries = timeSlots.flatMap((slot) => [slot.startTime, slot.endTime])
    return Array.from(new Set(allBoundaries))
      .map((time) => ({ time, minutes: timeToMinutes(time, -1) }))
      .filter((item) => item.minutes >= timelineScale.startMinutes && item.minutes <= timelineScale.endMinutes)
      .sort((left, right) => left.minutes - right.minutes)
  }, [timeSlots, timelineScale.endMinutes, timelineScale.startMinutes])
  const visibleBoundaryTimes = showBellGuides
    ? boundaryTimes
    : boundaryTimes.filter((item) => item.minutes === timelineScale.startMinutes || item.minutes === timelineScale.endMinutes)
  const bellBoundaryMinutes = boundaryTimes.map((item) => item.minutes)
  const halfHourGridPercent = (30 / timelineScale.durationMinutes) * 100

  const busyBlocks = useMemo(() => {
    const blocks = new Map<string, BusyBlock>()
    const add = (day: number, startTime: string | undefined, endTime: string | undefined, kind: BusyKind, label: string, seriesId: number, sourceSlotId: number, blocksPlacement = true) => {
      if (!startTime || !endTime) return
      const key = `${day}|${startTime}|${endTime}`
      const current = blocks.get(key) ?? { day, startTime, endTime, kinds: new Set<BusyKind>(), labels: new Set<string>(), blocksPlacement: false, references: new Map() }
      current.kinds.add(kind)
      current.labels.add(label)
      current.blocksPlacement ||= blocksPlacement
      if (seriesId > 0 && sourceSlotId > 0) {
        const referenceKey = `${seriesId}:${sourceSlotId}`
        const reference = current.references.get(referenceKey) ?? { seriesId, sourceSlotId, kinds: new Set<BusyKind>() }
        reference.kinds.add(kind)
        current.references.set(referenceKey, reference)
      }
      blocks.set(key, current)
    }
    teacherBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'teacher', slot.seriesName || 'Преподаватель занят', slot.seriesId, slot.sourceSlotId))
    roomBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'room', slot.seriesName || 'Аудитория занята', slot.seriesId, slot.sourceSlotId))
    studentBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'students', slot.seriesName || 'Конфликт состава слушателей', slot.seriesId, slot.sourceSlotId, slot.hasDirectMatch))
    return Array.from(blocks.values())
  }, [roomBusySlots, studentBusySlots, teacherBusySlots])

  const isOccupied = (identity: string, day: number, startTime: string, endTime: string): boolean => (
    busyBlocks.some((block) => block.blocksPlacement && block.day === day && intervalsOverlap(startTime, endTime, block.startTime, block.endTime))
    || selectedPlacements.some((placement) => (
      placement.identity !== identity
      && placement.day === day
      && intervalsOverlap(startTime, endTime, placement.startTime, placement.endTime)
    ))
  )

  const pointToDayAndMinute = (clientX: number, clientY: number): { day: number; minute: number } | null => {
    const body = bodyRef.current
    if (!body) return null
    const rect = body.getBoundingClientRect()
    const timeColumnWidth = TIME_COLUMN_WIDTH
    const dayAreaWidth = rect.width - timeColumnWidth
    if (dayAreaWidth <= 0) return null
    const day = Math.max(0, Math.min(5, Math.floor((clientX - rect.left - timeColumnWidth) / (dayAreaWidth / 6))))
    const minute = timelineScale.startMinutes + ((clientY - rect.top) / rect.height) * timelineScale.durationMinutes
    return { day, minute: Math.max(timelineScale.startMinutes, Math.min(timelineScale.endMinutes, Math.round(minute))) }
  }

  const addAtPoint = (day: number, clientY: number, target: HTMLDivElement) => {
    const rect = target.getBoundingClientRect()
    const rawMinutes = timelineScale.startMinutes + ((clientY - rect.top) / rect.height) * timelineScale.durationMinutes
    const durationMinutes = Math.max(1, Math.min(timelineScale.durationMinutes, Math.round(defaultLessonDurationMinutes)))
    const startMinutes = Math.max(timelineScale.startMinutes, Math.min(timelineScale.endMinutes - durationMinutes, Math.round(rawMinutes)))
    const startTime = minutesToTime(startMinutes)
    const endTime = minutesToTime(startMinutes + durationMinutes)
    const pair = showBellGuides ? resolvePairForInterval(startTime, endTime, timeSlots) : null
    const isPair = pair != null && pair.kind !== 'free'
    onCreatePlacement({
      day,
      canonicalPairIndex: isPair ? pair.canonicalPairIndex : null,
      placementMode: isPair ? 'pair' : 'free',
      paraNumId: isPair ? pair.paraNumId : null,
      paraNum: isPair ? pair.paraNum : null,
      bellSchemaId: isPair ? selectedBellSchemaId : null,
      startTime,
      endTime
    })
  }

  const beginInteraction = (event: ReactPointerEvent, placement: SelectedPlacement, mode: Interaction['mode']) => {
    if (!placement.startTime || !placement.endTime) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointToDayAndMinute(event.clientX, event.clientY)
    const startMinutes = timeToMinutes(placement.startTime, timelineScale.startMinutes)
    const endMinutes = timeToMinutes(placement.endTime, startMinutes + 1)
    interactionRef.current = {
      identity: placement.identity,
      mode,
      durationMinutes: Math.max(1, endMinutes - startMinutes),
      pointerOffsetMinutes: mode === 'move' && point ? point.minute - startMinutes : 0,
      pointerStartX: event.clientX,
      pointerStartY: event.clientY,
      origin: { identity: placement.identity, day: placement.day, startTime: placement.startTime, endTime: placement.endTime, blocked: false },
      active: false
    }
    previewRef.current = interactionRef.current.origin
    setPreview(interactionRef.current.origin)
  }

  const updateInteraction = (event: ReactPointerEvent) => {
    const interaction = interactionRef.current
    const point = pointToDayAndMinute(event.clientX, event.clientY)
    if (!interaction || !point) return
    if (!interaction.active) {
      const distance = Math.hypot(event.clientX - interaction.pointerStartX, event.clientY - interaction.pointerStartY)
      if (distance < DRAG_THRESHOLD_PX) return
      interaction.active = true
    }
    let nextPreview: Preview
    if (interaction.mode === 'move') {
      const rawStartMinutes = Math.max(timelineScale.startMinutes, Math.min(timelineScale.endMinutes - interaction.durationMinutes, point.minute - interaction.pointerOffsetMinutes))
      const snappedInterval = showBellGuides
        ? snapIntervalToBellBoundary(rawStartMinutes, rawStartMinutes + interaction.durationMinutes, bellBoundaryMinutes, BELL_SNAP_THRESHOLD_MINUTES)
        : { startMinute: rawStartMinutes, endMinute: rawStartMinutes + interaction.durationMinutes }
      const startMinutes = Math.max(timelineScale.startMinutes, Math.min(timelineScale.endMinutes - interaction.durationMinutes, snappedInterval.startMinute))
      const startTime = minutesToTime(startMinutes)
      const endTime = minutesToTime(startMinutes + interaction.durationMinutes)
      nextPreview = { identity: interaction.identity, day: point.day, startTime, endTime, blocked: isOccupied(interaction.identity, point.day, startTime, endTime) }
    } else if (interaction.mode === 'resize-start') {
      const endMinutes = timeToMinutes(interaction.origin.endTime, timelineScale.endMinutes)
      const requestedMinute = showBellGuides
        ? snapMinuteToBellBoundary(point.minute, bellBoundaryMinutes, BELL_SNAP_THRESHOLD_MINUTES)
        : point.minute
      const startTime = minutesToTime(Math.max(timelineScale.startMinutes, Math.min(endMinutes - 1, requestedMinute)))
      nextPreview = { ...interaction.origin, startTime, blocked: isOccupied(interaction.identity, interaction.origin.day, startTime, interaction.origin.endTime) }
    } else {
      const startMinutes = timeToMinutes(interaction.origin.startTime, timelineScale.startMinutes)
      const requestedMinute = showBellGuides
        ? snapMinuteToBellBoundary(point.minute, bellBoundaryMinutes, BELL_SNAP_THRESHOLD_MINUTES)
        : point.minute
      const endTime = minutesToTime(Math.min(timelineScale.endMinutes, Math.max(startMinutes + 1, requestedMinute)))
      nextPreview = { ...interaction.origin, endTime, blocked: isOccupied(interaction.identity, interaction.origin.day, interaction.origin.startTime, endTime) }
    }
    previewRef.current = nextPreview
    setPreview(nextPreview)
  }

  const finishInteraction = (event: ReactPointerEvent) => {
    const interaction = interactionRef.current
    if (!interaction) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const finalPreview = previewRef.current
    suppressClickRef.current = interaction.active
    if (finalPreview && interaction.active) {
      if (finalPreview.blocked) {
        onBlockedPlacement?.()
      } else if (interaction.mode === 'move') {
        onMovePlacement(finalPreview.identity, finalPreview.day, finalPreview.startTime, finalPreview.endTime)
      } else {
        onResizePlacement(finalPreview.identity, finalPreview.startTime, finalPreview.endTime)
      }
    }
    interactionRef.current = null
    previewRef.current = null
    setPreview(null)
  }

  const cancelInteraction = (event: ReactPointerEvent) => {
    const interaction = interactionRef.current
    if (!interaction) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    suppressClickRef.current = interaction.active
    interactionRef.current = null
    previewRef.current = null
    setPreview(null)
  }

  const interactionActive = preview != null && interactionRef.current?.active === true
  const resizeActive = preview != null && interactionRef.current?.mode !== 'move'
  const previewGeometry = preview ? timeGeometry(preview.startTime, preview.endTime, timelineScale) : null

  return (
    <div className={`flex h-full min-h-0 select-none flex-col overflow-hidden rounded-lg border border-[#dbe3ec] bg-white ${resizeActive ? '!cursor-ns-resize [&_*]:!cursor-ns-resize' : ''}`} onDragStart={(event) => event.preventDefault()}>
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div className="flex h-full min-w-[760px] flex-col">
          <div className="grid grid-cols-[48px_repeat(6,minmax(120px,1fr))] border-b border-[#dbe3ec] bg-[#fbfdff]">
            <div className="border-r border-[#e5eaf0]" />
            {DAYS.map((day) => <div key={day} className="border-r border-[#e5eaf0] py-2 text-center text-sm font-semibold text-[#0f172a] last:border-r-0">{day}</div>)}
          </div>
          <div ref={bodyRef} className="relative grid min-h-0 flex-1 grid-cols-[48px_repeat(6,minmax(120px,1fr))]">
            <div className="relative min-h-0 border-r border-[#dbe3ec] bg-[#fbfdff]">
              {visibleBoundaryTimes.map(({ time, minutes }) => {
                const top = ((minutes - timelineScale.startMinutes) / timelineScale.durationMinutes) * 100
                const edgeClass = minutes === timelineScale.startMinutes ? '' : minutes === timelineScale.endMinutes ? '-translate-y-full' : '-translate-y-1/2'
                return <span key={`scale-time-${time}`} className={`absolute right-1 z-20 text-[10px] font-semibold text-[#52677c] ${edgeClass}`} style={{ top: `${top}%` }}>{time}</span>
              })}
              {showBellGuides ? timeSlots.map((guide) => {
                const geometry = timeGeometry(guide.startTime, guide.endTime, timelineScale)
                return guide.number && geometry ? <span key={`scale-pair-${guide.paraNumId ?? guide.number}`} className="absolute left-1 z-10 -translate-y-1/2 rounded border border-[#b8cce0] bg-[#edf5fb] px-1 py-0.5 text-[9px] font-semibold leading-none text-[#416986]" style={{ top: `${geometry.top + geometry.height / 2}%` }}>{guide.number} пара</span> : null
              }) : null}
            </div>
            {DAYS.map((day, dayIndex) => (
              <div key={day} className="relative min-h-0 cursor-crosshair border-r border-[#e5eaf0] last:border-r-0" style={{ backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${halfHourGridPercent}% - 1px), #edf1f5 ${halfHourGridPercent}%)` }} onClick={(event) => addAtPoint(dayIndex, event.clientY, event.currentTarget)} aria-label={`Добавить время занятия: ${day}`}>
                {showBellGuides ? timeSlots.map((guide) => {
                  const geometry = timeGeometry(guide.startTime, guide.endTime, timelineScale)
                  return geometry ? <button key={`${guide.paraNumId ?? guide.number ?? 'guide'}:${guide.startTime}:${guide.endTime}`} type="button" className="absolute left-0 right-0 z-0 overflow-hidden border-y border-dashed border-[#9eb8cf]/80 bg-[#eaf3fa]/25 text-left hover:bg-[#dcecf8]/45" style={{ top: `${geometry.top}%`, height: `${geometry.height}%` }} onClick={(event) => { event.stopPropagation(); onCreatePlacement(createAbsolutePlacementFromGuide(dayIndex, guide, selectedBellSchemaId, timeSlots.indexOf(guide))) }} title={`Добавить занятие ${guide.number ? `${guide.number} пара, ` : ''}${guide.startTime}–${guide.endTime}`} aria-label={`Добавить занятие ${guide.number ? `${guide.number} пара, ` : ''}${guide.startTime}–${guide.endTime}`} /> : null
                }) : null}
                {busyBlocks.filter((block) => block.day === dayIndex).map((block) => {
                  const geometry = timeGeometry(block.startTime, block.endTime, timelineScale)
                  if (!geometry) return null
                  const studentSlots = studentBusySlots.filter((busy) => busy.day === block.day && busy.startTime === block.startTime && busy.endTime === block.endTime)
                  const labels = busyKindLabels(block.kinds, studentSlots)
                  const references = Array.from(block.references.values()).map((reference) => ({ seriesId: reference.seriesId, sourceSlotId: reference.sourceSlotId, kinds: Array.from(reference.kinds) }))
                  return <button key={`${block.startTime}-${block.endTime}`} type="button" className="absolute left-2 right-2 z-[1] overflow-hidden rounded-md border p-2 text-left text-[10px] leading-3 text-[#334155] shadow-sm hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82b6]" style={{ top: `${geometry.top}%`, height: `${Math.max(3, geometry.height)}%`, ...busyBlockStyle(block.kinds) }} onClick={(event) => { event.stopPropagation(); onOpenConflictContext?.(references) }} title={`${Array.from(block.labels).join(', ')}. Открыть подробности.`}><div className="font-bold">{block.startTime} – {block.endTime}</div><div className="mt-1 line-clamp-2 font-semibold text-[#0f172a]">{Array.from(block.labels).filter((label) => !label.startsWith('Студенты')).join(', ') || 'Конфликт состава слушателей'}</div><div className="mt-1 flex flex-wrap gap-1 font-semibold">{labels.map((label) => { const kind = label.startsWith('Преподаватель') ? 'teacher' : label.startsWith('Аудитория') ? 'room' : 'students'; const color = kind === 'teacher' ? 'border-[#efaaa3] bg-[#fff0ee] text-[#9f3028]' : kind === 'room' ? 'border-[#efbf73] bg-[#fff7e7] text-[#945c08]' : 'border-[#b9a8df] bg-[#f6f2ff] text-[#604697]'; return <span key={kind} className={`rounded border px-1 ${color}`}>{label}</span> })}</div></button>
                })}
                {selectedPlacements.filter((placement) => placement.day === dayIndex).map((placement) => {
                  if (!placement.startTime || !placement.endTime) return null
                  const geometry = timeGeometry(placement.startTime, placement.endTime, timelineScale)
                  if (!geometry) return null
                  const isPreview = preview?.identity === placement.identity
                  return (
                    <div
                      key={placement.identity}
                      className={`absolute left-2 right-2 z-10 touch-none cursor-grab overflow-hidden rounded-md border px-2 py-2.5 text-left shadow-sm transition-[box-shadow,border-color,opacity] hover:shadow-md active:cursor-grabbing ${isPreview && interactionActive ? 'opacity-25' : ''} border-[#6aa5dc] bg-gradient-to-br from-[#eef7ff] to-[#f8fbff] hover:border-[#2f7fc1]`}
                      style={{ top: `${geometry.top}%`, height: `${Math.max(3.5, geometry.height)}%` }}
                      onPointerDown={(event) => beginInteraction(event, placement, 'move')}
                      onPointerMove={updateInteraction}
                      onPointerUp={finishInteraction}
                      onPointerCancel={cancelInteraction}
                      onClick={(event) => {
                        event.stopPropagation()
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false
                          return
                        }
                        onEditPlacement(placement.identity)
                      }}
                      title="Перетащите занятие; потяните верхний или нижний край для изменения времени"
                    >
                      <button
                        type="button"
                        className="group/resize absolute left-0 right-0 top-0 z-20 h-3 touch-none"
                        style={{ cursor: 'ns-resize' }}
                        onPointerDown={(event) => beginInteraction(event, placement, 'resize-start')}
                        onPointerMove={updateInteraction}
                        onPointerUp={finishInteraction}
                        onPointerCancel={cancelInteraction}
                        aria-label="Изменить время начала"
                        title="Потяните, чтобы изменить время начала"
                      >
                        <span className="absolute left-1/2 top-0.5 h-0.5 w-8 -translate-x-1/2 rounded bg-[#5f98c5] opacity-50 transition-opacity group-hover/resize:opacity-100" />
                      </button>
                      <button type="button" className="absolute right-1 top-1 z-30 flex h-5 w-5 items-center justify-center rounded text-base leading-none text-[#64748b] hover:bg-white hover:text-[#0f172a]" onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onDeletePlacement(placement.identity) }} aria-label="Удалить размещение">×</button>
                      <div className="pr-5 text-xs font-bold text-[#1769aa]">{placement.startTime} – {placement.endTime}</div>
                      <div className="mt-1 truncate text-xs font-semibold text-[#0f172a]">{placement.auditoriya || 'Аудитория не выбрана'}</div>
                      {teacherNames.length > 0 && (
                        <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11px] leading-3 text-[#334155]" title={teacherNames.join(', ')}>
                          {teacherNames.map((name, index) => (
                            <span key={name}>{compactTeacherName(name)}{index < teacherNames.length - 1 ? ',' : ''}</span>
                          ))}
                        </div>
                      )}
                      {timeToMinutes(placement.endTime, 0) - timeToMinutes(placement.startTime, 0) >= 75 ? <div className="mt-1 text-[10px] leading-3 text-[#64748b]">{formatWeekPattern(placement)}</div> : null}
                      <button
                        type="button"
                        className="group/resize absolute bottom-0 left-0 right-0 z-20 h-3 touch-none"
                        style={{ cursor: 'ns-resize' }}
                        onPointerDown={(event) => beginInteraction(event, placement, 'resize-end')}
                        onPointerMove={updateInteraction}
                        onPointerUp={finishInteraction}
                        onPointerCancel={cancelInteraction}
                        aria-label="Изменить время окончания"
                        title="Потяните, чтобы изменить время окончания"
                      >
                        <span className="absolute bottom-0.5 left-1/2 h-0.5 w-8 -translate-x-1/2 rounded bg-[#5f98c5] opacity-50 transition-opacity group-hover/resize:opacity-100" />
                      </button>
                    </div>
                  )
                })}
                {preview && previewGeometry && interactionActive && preview.day === dayIndex ? (
                  <div
                    className={`pointer-events-none absolute left-2 right-2 z-50 overflow-hidden rounded-md border px-2 py-2.5 text-left shadow-lg ${preview.blocked ? 'border-red-500 bg-red-50 text-red-900 shadow-red-200' : 'border-[#2f7fc1] bg-[#eef7ff] text-[#0f172a] shadow-[#2f7fc1]/20'}`}
                    style={{ top: `${previewGeometry.top}%`, height: `${Math.max(3.5, previewGeometry.height)}%` }}
                    aria-hidden="true"
                  >
                    <div className={`text-xs font-bold ${preview.blocked ? 'text-red-700' : 'text-[#1769aa]'}`}>{preview.startTime} – {preview.endTime}</div>
                    <div className="mt-1 truncate text-xs font-semibold">{selectedPlacements.find((placement) => placement.identity === preview.identity)?.auditoriya || 'Аудитория не выбрана'}</div>
                    {preview.blocked ? <div className="mt-1 text-[10px] font-semibold">Интервал занят — изменение будет отменено</div> : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
