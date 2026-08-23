'use client'

import { useMemo } from 'react'
import { occupiesPair } from '@/lib/schedule-grid-occupancy'
import type { SeriesPlacementMode } from '@/lib/series-placement-mode'
import {
  selectPlacementsForPairCell,
  type SelectedPlacement
} from '@/lib/series-placement-projection'

export interface ScheduleSlot {
  id?: number | null
  placementMode?: SeriesPlacementMode | null
  paraNumId?: number | null
  paraNum?: number | null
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
export interface TeacherBusySlot { prepodId: number; day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; seriesId: number; seriesName: string; startWeek?: number | null; endWeek?: number | null; skipWeeks?: number | null }
export interface RoomBusySlot { roomId: number; roomName: string; roomNumber: string; day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; seriesId: number; seriesName: string }
export interface StudentBusyConflict { studentId: number; studentName: string; seriesId: number; seriesName: string; audienceId: number; audienceName: string }
export interface StudentBusySlot { day: number; slot: number; paraNum?: number | null; startTime?: string; endTime?: string; busyStudentCount: number; selectedStudentCount: number; conflictingSeriesCount: number; conflictingAudienceCount: number; conflicts: StudentBusyConflict[] }

interface ScheduleGridProps {
  viewMode: 'pairs' | 'free'
  weekTemplate: ScheduleSlot[][]
  selectedPlacements: SelectedPlacement[]
  timeSlots: TimeSlot[]
  teacherBusySlots?: TeacherBusySlot[]
  roomBusySlots?: RoomBusySlot[]
  studentBusySlots?: StudentBusySlot[]
  semesterWeeks: number
  candidateSkipWeeks: number
  defaultLessonDurationMinutes?: number
  onToggleSlot: (day: number, slot: number, auditoriya?: string, roomId?: number | null) => void
  onOpenAuditoriumModal: (day: number, slot: number, startTime?: string, endTime?: string, placementMode?: SeriesPlacementMode) => void
  onMoveSlot: (fromDay: number, fromSlot: number, toDay: number, toSlot: number, suggestedStartWeek?: number) => void
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const START_HOUR = 8
const END_HOUR = 20
const GRID_MINUTES = (END_HOUR - START_HOUR) * 60
type BusyKind = 'teacher' | 'room' | 'students'
type BusyBlock = { day: number; startTime: string; endTime: string; kinds: Set<BusyKind>; labels: Set<string> }

function busyPalette(kinds: Set<BusyKind>): string {
  if (kinds.has('teacher')) return 'border-[#efaaa3] bg-[#fff0ee] text-[#9f3028]'
  if (kinds.has('room')) return 'border-[#efbf73] bg-[#fff7e7] text-[#945c08]'
  return 'border-[#b9a8df] bg-[#f6f2ff] text-[#604697]'
}

function busyKindLabels(kinds: Set<BusyKind>, studentCount: number): string[] {
  return [
    kinds.has('teacher') ? 'Преподаватель занят' : '',
    kinds.has('room') ? 'Аудитория занята' : '',
    kinds.has('students') ? `Студенты заняты${studentCount > 0 ? `: ${studentCount}` : ''}` : ''
  ].filter(Boolean)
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

function formatWeekPattern(slot: Pick<ScheduleSlot, 'startWeek' | 'endWeek' | 'skipWeeks'>): string {
  const start = slot.startWeek ?? 1
  const end = slot.endWeek
  const range = end && end !== start ? `${start}–${end} нед.` : `с ${start} нед.`
  if (slot.skipWeeks === 1) return `${range}, через неделю`
  if (slot.skipWeeks && slot.skipWeeks > 1) return `${range}, раз в ${slot.skipWeeks + 1} нед.`
  return `${range}, каждую неделю`
}

export default function ScheduleGrid({ viewMode, weekTemplate, selectedPlacements, timeSlots, teacherBusySlots = [], roomBusySlots = [], studentBusySlots = [], defaultLessonDurationMinutes = 90, onToggleSlot, onOpenAuditoriumModal }: ScheduleGridProps) {
  const hours = useMemo(() => Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, index) => START_HOUR + index), [])
  const busyBlocks = useMemo(() => {
    const blocks = new Map<string, BusyBlock>()
    const add = (day: number, startTime: string | undefined, endTime: string | undefined, kind: BusyKind, label: string) => {
      if (!startTime || !endTime) return
      const key = `${day}|${startTime}|${endTime}`
      const current = blocks.get(key) ?? { day, startTime, endTime, kinds: new Set<BusyKind>(), labels: new Set<string>() }
      current.kinds.add(kind)
      current.labels.add(label)
      blocks.set(key, current)
    }
    teacherBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'teacher', slot.seriesName || 'Преподаватель занят'))
    roomBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'room', slot.seriesName || 'Аудитория занята'))
    studentBusySlots.forEach((slot) => add(slot.day, slot.startTime, slot.endTime, 'students', `Студенты заняты: ${slot.busyStudentCount}`))
    return Array.from(blocks.values())
  }, [roomBusySlots, studentBusySlots, teacherBusySlots])

  const addAtPoint = (day: number, clientY: number, target: HTMLDivElement) => {
    const freeSlot = weekTemplate[day]?.find((slot) => !slot.isSelected)
    if (!freeSlot) return
    const rect = target.getBoundingClientRect()
    const rawMinutes = START_HOUR * 60 + ((clientY - rect.top) / rect.height) * (END_HOUR - START_HOUR) * 60
    const durationMinutes = Math.max(5, Math.min(GRID_MINUTES, Math.round(defaultLessonDurationMinutes / 5) * 5))
    const startMinutes = Math.max(START_HOUR * 60, Math.min((END_HOUR * 60) - durationMinutes, Math.round(rawMinutes / 30) * 30))
    const endMinutes = startMinutes + durationMinutes
    onOpenAuditoriumModal(day, freeSlot.slot, minutesToTime(startMinutes), minutesToTime(endMinutes), 'free')
  }

  if (viewMode === 'pairs') {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-[#dbe3ec] bg-white">
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="flex h-full min-w-[760px] flex-col">
            <div className="grid shrink-0 grid-cols-[110px_repeat(6,minmax(105px,1fr))] border-b border-[#dbe3ec] bg-[#fbfdff]">
              <div className="border-r border-[#e5eaf0] py-2 text-center text-xs font-semibold text-[#64748b]">Пара / время</div>
              {DAYS.map((day) => <div key={day} className="border-r border-[#e5eaf0] py-2 text-center text-sm font-semibold text-[#0f172a] last:border-r-0">{day}</div>)}
            </div>
            <div className="grid min-h-0 flex-1 grid-rows-6">
              {timeSlots.slice(0, 6).map((pair, slotIndex) => (
                <div key={slotIndex} className="grid min-h-0 grid-cols-[110px_repeat(6,minmax(105px,1fr))] border-b border-[#e5eaf0] last:border-b-0">
                  <div className="flex min-h-0 flex-col items-center justify-center border-r border-[#e5eaf0] bg-[#fbfdff] px-1 text-center">
                    <div className="text-xs font-bold text-[#1e293b]">{slotIndex + 1} пара</div>
                    <div className="mt-0.5 text-[10px] text-[#64748b]">{pair.startTime}–{pair.endTime}</div>
                  </div>
                  {DAYS.map((day, dayIndex) => {
                    const cellPlacements = selectPlacementsForPairCell(selectedPlacements, dayIndex, slotIndex, pair)
                    const teacherBusy = teacherBusySlots.some((busy) => occupiesPair(busy, dayIndex, slotIndex, pair))
                    const roomBusy = roomBusySlots.some((busy) => occupiesPair(busy, dayIndex, slotIndex, pair))
                    const studentBusyCount = studentBusySlots
                      .filter((busy) => occupiesPair(busy, dayIndex, slotIndex, pair))
                      .reduce((maximum, busy) => Math.max(maximum, busy.busyStudentCount), 0)
                    const busyLabels = [
                      teacherBusy ? 'Преподаватель занят' : '',
                      roomBusy ? 'Аудитория занята' : '',
                      studentBusyCount > 0 ? `Студенты заняты: ${studentBusyCount}` : ''
                    ].filter(Boolean)
                    const isBusy = busyLabels.length > 0
                    const pairBusyBlocks = busyBlocks.filter((block) => occupiesPair(block, dayIndex, slotIndex, pair))

                    return (
                      <div key={day} className={`relative min-h-0 border-r border-[#e5eaf0] p-1 last:border-r-0 ${isBusy && cellPlacements.length === 0 ? 'bg-[#fff8ed]' : ''}`}>
                        {cellPlacements.length > 0 ? (
                          <div className="flex h-full min-h-[38px] flex-col gap-1 overflow-y-auto">
                            {cellPlacements.map((placement) => (
                              <div key={`${placement.id ?? 'new'}-${placement.sourceDay}-${placement.sourceSlot}`} className="relative flex min-h-[38px] flex-1 flex-col justify-center overflow-hidden rounded-md border border-[#6aa5dc] bg-[#eef7ff] px-2 py-1 pr-6 shadow-sm">
                                <button type="button" className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded text-sm leading-none text-[#64748b] hover:bg-white hover:text-[#0f172a]" onClick={() => onToggleSlot(placement.sourceDay, placement.sourceSlot)} aria-label="Удалить размещение">×</button>
                                <button type="button" className="min-h-0 text-left" onClick={() => onOpenAuditoriumModal(placement.sourceDay, placement.sourceSlot)}>
                                  {placement.placementMode === 'free' ? <div className="truncate text-[10px] font-bold text-[#1769aa]">{placement.startTime}–{placement.endTime}</div> : null}
                                  <div className="truncate text-[11px] font-semibold text-[#1769aa]">{placement.auditoriya || 'Аудитория не выбрана'}</div>
                                  <div className="mt-0.5 truncate text-[9px] text-[#64748b]">{formatWeekPattern(placement)}</div>
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <button
                            type="button"
                            className={`flex h-full min-h-[38px] w-full flex-col gap-1 overflow-hidden rounded-md border p-1 text-[9px] font-semibold leading-3 ${isBusy ? 'border-[#dbe3ec] bg-white text-[#475569]' : 'items-center justify-center border-[#e2e8f0] bg-white text-[#94a3b8] hover:border-[#6aa5dc] hover:text-[#1769aa]'}`}
                            onClick={() => onOpenAuditoriumModal(dayIndex, slotIndex, pair.startTime, pair.endTime, 'pair')}
                            title={busyLabels.join('\n') || `Добавить: ${day}, ${slotIndex + 1} пара`}
                          >
                            {pairBusyBlocks.length > 0 ? pairBusyBlocks.map((block) => {
                              const count = studentBusySlots
                                .filter((busy) => busy.day === block.day && busy.startTime === block.startTime && busy.endTime === block.endTime)
                                .reduce((maximum, busy) => Math.max(maximum, busy.busyStudentCount), 0)
                              return (
                                <span key={`${block.startTime}-${block.endTime}`} className={`block w-full rounded border px-1 py-0.5 ${busyPalette(block.kinds)}`}>
                                  <span className="block font-bold">{block.startTime}–{block.endTime}</span>
                                  <span className="block truncate">{busyKindLabels(block.kinds, count).join(' · ')}</span>
                                </span>
                              )
                            }) : busyLabels.length > 0 ? busyLabels.map((label) => <span key={label}>{label}</span>) : '+'}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-[#dbe3ec] bg-white">
      <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
      <div className="flex h-full min-w-[760px] flex-col">
        <div className="grid grid-cols-[58px_repeat(6,minmax(120px,1fr))] border-b border-[#dbe3ec] bg-[#fbfdff]">
          <div className="border-r border-[#e5eaf0]" />
          {DAYS.map((day) => <div key={day} className="border-r border-[#e5eaf0] py-2 text-center text-sm font-semibold text-[#0f172a] last:border-r-0">{day}</div>)}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-[58px_repeat(6,minmax(120px,1fr))]">
          <div className="relative min-h-0 border-r border-[#dbe3ec] bg-[#fbfdff]">
            {hours.map((hour, index) => (
              <span key={hour} className="absolute right-2 -translate-y-1/2 text-[11px] font-medium text-[#64748b]" style={{ top: `${Math.min(99.8, (index / (END_HOUR - START_HOUR)) * 100)}%` }}>
                {String(hour).padStart(2, '0')}:00
              </span>
            ))}
          </div>

          {DAYS.map((day, dayIndex) => (
            <div
              key={day}
              className="relative min-h-0 cursor-crosshair border-r border-[#e5eaf0] last:border-r-0"
              style={{ backgroundImage: 'repeating-linear-gradient(to bottom, transparent 0, transparent calc(4.1667% - 1px), #edf1f5 4.1667%, transparent calc(4.1667% + 1px), transparent calc(8.3333% - 1px), #dfe6ee 8.3333%)' }}
              onClick={(event) => addAtPoint(dayIndex, event.clientY, event.currentTarget)}
              aria-label={`Добавить время занятия: ${day}`}
            >
              {busyBlocks.filter((block) => block.day === dayIndex).map((block) => {
                const startMinutes = timeToMinutes(block.startTime, START_HOUR * 60)
                const endMinutes = Math.max(startMinutes + 15, timeToMinutes(block.endTime, startMinutes + 90))
                const top = ((startMinutes - START_HOUR * 60) / GRID_MINUTES) * 100
                const height = ((endMinutes - startMinutes) / GRID_MINUTES) * 100
                const studentCount = studentBusySlots
                  .filter((busy) => busy.day === block.day && busy.startTime === block.startTime && busy.endTime === block.endTime)
                  .reduce((maximum, busy) => Math.max(maximum, busy.busyStudentCount), 0)
                return (
                  <div
                    key={`${block.startTime}-${block.endTime}`}
                    className={`absolute left-2 right-2 overflow-hidden rounded-md border p-2 text-[10px] leading-3 opacity-80 ${busyPalette(block.kinds)}`}
                    style={{ top: `${Math.max(0, top)}%`, height: `${Math.max(3, Math.min(height, 100 - top))}%` }}
                    onClick={(event) => event.stopPropagation()}
                    title={Array.from(block.labels).join(', ')}
                  >
                    <div className="font-bold">{block.startTime} – {block.endTime}</div>
                    <div className="mt-1 line-clamp-2 font-semibold">{busyKindLabels(block.kinds, studentCount).join(' · ')}</div>
                  </div>
                )
              })}
              {selectedPlacements.filter((placement) => placement.sourceDay === dayIndex).map((placement) => {
                const fallback = timeSlots[placement.canonicalPairIndex ?? placement.sourceSlot]
                const startTime = placement.startTime || fallback?.startTime || '08:00'
                const endTime = placement.endTime || fallback?.endTime || '09:30'
                const startMinutes = timeToMinutes(startTime, START_HOUR * 60)
                const endMinutes = Math.max(startMinutes + 15, timeToMinutes(endTime, startMinutes + 90))
                const top = ((startMinutes - START_HOUR * 60) / GRID_MINUTES) * 100
                const height = ((endMinutes - startMinutes) / GRID_MINUTES) * 100
                return (
                  <div
                    key={`${placement.id ?? 'new'}-${placement.sourceDay}-${placement.sourceSlot}`}
                    className="absolute left-2 right-2 z-10 cursor-pointer overflow-hidden rounded-md border border-[#6aa5dc] bg-gradient-to-br from-[#eef7ff] to-[#f8fbff] p-2 text-left shadow-sm hover:border-[#2f7fc1] hover:shadow-md"
                    style={{ top: `${Math.max(0, top)}%`, height: `${Math.max(3.5, Math.min(height, 100 - top))}%` }}
                    onClick={(event) => { event.stopPropagation(); onOpenAuditoriumModal(placement.sourceDay, placement.sourceSlot) }}
                    title="Открыть параметры размещения"
                  >
                    <button type="button" className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded text-base leading-none text-[#64748b] hover:bg-white hover:text-[#0f172a]" onClick={(event) => { event.stopPropagation(); onToggleSlot(placement.sourceDay, placement.sourceSlot) }} aria-label="Удалить размещение">×</button>
                    <div className="pr-5 text-xs font-bold text-[#1769aa]">{startTime} – {endTime}</div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#0f172a]">{placement.auditoriya || 'Аудитория не выбрана'}</div>
                    {endMinutes - startMinutes >= 75 ? <div className="mt-1 text-[10px] leading-3 text-[#64748b]">{formatWeekPattern(placement)}</div> : null}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      </div>
    </div>
  )
}
