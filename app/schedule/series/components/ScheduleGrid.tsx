'use client';

import { useState, type DragEvent } from 'react'
import { findAlternatingStartWeek } from '@/lib/series-alternating-placement'

export interface ScheduleSlot {
  id?: number | null
  day: number // 0-5 (Пн-Сб)
  slot: number // 0-5 (1-6 пары)
  isSelected: boolean
  auditoriya?: string // Выбранная аудитория для этого слота
  roomId?: number | null
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
  comment?: string
}

export interface TimeSlot {
  startTime: string
  endTime: string
}

interface ScheduleGridProps {
  weekTemplate: ScheduleSlot[][]
  timeSlots: TimeSlot[]
  teacherBusySlots?: TeacherBusySlot[]
  roomBusySlots?: RoomBusySlot[]
  studentBusySlots?: StudentBusySlot[]
  semesterWeeks: number
  candidateSkipWeeks: number
  onToggleSlot: (day: number, slot: number, auditoriya?: string, roomId?: number | null) => void
  onOpenAuditoriumModal: (day: number, slot: number) => void
  onMoveSlot: (fromDay: number, fromSlot: number, toDay: number, toSlot: number, suggestedStartWeek?: number) => void
}

interface GridCell {
  day: number
  slot: number
}

export interface TeacherBusySlot {
  prepodId: number
  day: number
  slot: number
  seriesId: number
  seriesName: string
  startWeek?: number | null
  endWeek?: number | null
  skipWeeks?: number | null
}

export interface RoomBusySlot {
  roomId: number
  roomName: string
  roomNumber: string
  day: number
  slot: number
  seriesId: number
  seriesName: string
}

export interface StudentBusyConflict {
  studentId: number
  studentName: string
  seriesId: number
  seriesName: string
  audienceId: number
  audienceName: string
}

export interface StudentBusySlot {
  day: number
  slot: number
  busyStudentCount: number
  selectedStudentCount: number
  conflictingSeriesCount: number
  conflictingAudienceCount: number
  conflicts: StudentBusyConflict[]
}

const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const SLOTS = ['1', '2', '3', '4', '5', '6']

function formatWeekPattern(skipWeeks?: number | null): string {
  if (skipWeeks === 1) return 'через нед.'
  if (skipWeeks && skipWeeks > 1) return `+${skipWeeks} нед.`
  return 'кажд. нед.'
}

function formatSlotSummary(slot: ScheduleSlot): string {
  const room = slot.auditoriya ? slot.auditoriya.replace(/^Ауд\.\s*/i, '') : 'ауд.?'
  const startWeek = slot.startWeek ?? 1
  const endWeek = slot.endWeek ?? null
  const weeks = endWeek && endWeek !== startWeek ? `${startWeek}-${endWeek}` : `${startWeek}+`
  return `${room} · ${weeks} · ${formatWeekPattern(slot.skipWeeks)}`
}

function formatStudentBusyTitle(slot: StudentBusySlot): string {
  const details = slot.conflicts.slice(0, 12).map((conflict) => {
    const student = conflict.studentName || `Студент #${conflict.studentId}`
    const series = conflict.seriesName || `Серия #${conflict.seriesId}`
    const audience = conflict.audienceName ? `, ${conflict.audienceName}` : ''
    return `${student} — ${series}${audience}`
  })
  const remaining = Math.max(0, slot.conflicts.length - details.length)
  return [
    `Студенты заняты: ${slot.busyStudentCount} из ${slot.selectedStudentCount}`,
    ...details,
    ...(remaining > 0 ? [`Ещё конфликтов: ${remaining}`] : [])
  ].join('\n')
}

export default function ScheduleGrid({
  weekTemplate,
  timeSlots,
  teacherBusySlots = [],
  roomBusySlots = [],
  studentBusySlots = [],
  semesterWeeks,
  candidateSkipWeeks,
  onToggleSlot,
  onOpenAuditoriumModal,
  onMoveSlot
}: ScheduleGridProps) {
  const [draggedCell, setDraggedCell] = useState<GridCell | null>(null)
  const [dropTarget, setDropTarget] = useState<GridCell | null>(null)

  const teacherBusyByCell = new Map<string, TeacherBusySlot[]>()
  for (const busySlot of teacherBusySlots) {
    const key = `${busySlot.day}:${busySlot.slot}`
    const current = teacherBusyByCell.get(key) ?? []
    current.push(busySlot)
    teacherBusyByCell.set(key, current)
  }

  const roomBusyByCell = new Map<string, RoomBusySlot[]>()
  for (const busySlot of roomBusySlots) {
    const key = `${busySlot.day}:${busySlot.slot}`
    const current = roomBusyByCell.get(key) ?? []
    current.push(busySlot)
    roomBusyByCell.set(key, current)
  }

  const studentBusyByCell = new Map<string, StudentBusySlot>()
  for (const busySlot of studentBusySlots) {
    studentBusyByCell.set(`${busySlot.day}:${busySlot.slot}`, busySlot)
  }

  return (
    <div className="overflow-x-auto">
      <div className="min-w-full">
        {/* Заголовок таблицы */}
        <div className="mb-2 grid grid-cols-[150px_repeat(6,minmax(0,1fr))] gap-1">
          <div className="py-1 text-center text-sm font-semibold text-[#020817]">
            Пара / Время
          </div>
          {DAYS.map((day) => (
            <div key={day} className="py-1 text-center text-sm font-semibold text-[#020817]">
              {day}
            </div>
          ))}
        </div>

        {/* Строки с парами */}
        {SLOTS.map((slot, slotIndex) => (
          <div key={slotIndex} className="mb-1 grid grid-cols-[150px_repeat(6,minmax(0,1fr))] gap-1">
            <div className="rounded bg-[#f8fafc] py-1.5 text-center text-sm font-semibold text-[#020817]">
              <div>{slot} пара</div>
              <div className="text-xs font-normal text-[#475569]">
                {timeSlots[slotIndex].startTime}-{timeSlots[slotIndex].endTime}
              </div>
            </div>
            {DAYS.map((day, dayIndex) => {
              const slotData = weekTemplate[dayIndex][slotIndex]
              const teacherBusy = teacherBusyByCell.get(`${dayIndex}:${slotIndex}`) ?? []
              const roomBusy = roomBusyByCell.get(`${dayIndex}:${slotIndex}`) ?? []
              const studentBusy = studentBusyByCell.get(`${dayIndex}:${slotIndex}`) ?? null
              const alternatingStartWeek = findAlternatingStartWeek(teacherBusy, semesterWeeks, candidateSkipWeeks)
              const isAlternatingAvailable = alternatingStartWeek != null && roomBusy.length === 0 && studentBusy === null
              const teacherBusyTitle = teacherBusy.length > 0
                ? `${isAlternatingAvailable ? `Преподаватель занят через неделю; доступно с недели ${alternatingStartWeek}` : 'Преподаватель занят'}: ${Array.from(new Set(teacherBusy.map((item) => item.seriesName || `Серия #${item.seriesId}`))).join(', ')}`
                : null
              const roomBusyTitle = roomBusy.length > 0
                ? `Аудитория занята: ${Array.from(new Set(roomBusy.map((item) => item.seriesName || `Серия #${item.seriesId}`))).join(', ')}`
                : null
              const studentBusyTitle = studentBusy ? formatStudentBusyTitle(studentBusy) : null
              const busyTitle = [teacherBusyTitle, roomBusyTitle, studentBusyTitle].filter(Boolean).join('\n') || undefined
              const isBusy = teacherBusy.length > 0 || roomBusy.length > 0 || studentBusy !== null
              const isHardBusy = isBusy && !isAlternatingAvailable
              const isDragged = draggedCell?.day === dayIndex && draggedCell.slot === slotIndex
              const isDropTarget = dropTarget?.day === dayIndex && dropTarget.slot === slotIndex
              const canDrop = draggedCell !== null && !slotData.isSelected && !isHardBusy

              const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
                if (!canDrop) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'move'
                if (!isDropTarget) setDropTarget({ day: dayIndex, slot: slotIndex })
              }

              const handleDrop = (event: DragEvent<HTMLDivElement>) => {
                if (!canDrop || !draggedCell) return
                event.preventDefault()
                onMoveSlot(draggedCell.day, draggedCell.slot, dayIndex, slotIndex, alternatingStartWeek ?? undefined)
                setDraggedCell(null)
                setDropTarget(null)
              }

              return (
                <div
                  key={`${dayIndex}-${slotIndex}`}
                  draggable={slotData.isSelected}
                  onDragStart={(event) => {
                    if (!slotData.isSelected) return
                    event.dataTransfer.effectAllowed = 'move'
                    event.dataTransfer.setData('text/plain', `${dayIndex}:${slotIndex}`)
                    setDraggedCell({ day: dayIndex, slot: slotIndex })
                  }}
                  onDragEnd={() => {
                    setDraggedCell(null)
                    setDropTarget(null)
                  }}
                  onDragOver={handleDragOver}
                  onDragLeave={() => {
                    if (isDropTarget) setDropTarget(null)
                  }}
                  onDrop={handleDrop}
                  title={slotData.isSelected
                    ? `${busyTitle ? `${busyTitle}\n` : ''}Перетащите слот в свободную клетку`
                    : busyTitle}
                  className={`h-[47px] rounded-md border p-1 transition-colors ${
                    isDropTarget
                      ? 'border-[#3b82b6] bg-[#eaf5fc] shadow-[0_0_0_2px_rgba(59,130,182,0.18)]'
                    : isAlternatingAvailable
                      ? 'border-[#e5c66b] bg-[#fff8dc] shadow-[0_1px_2px_rgba(161,98,7,0.08)] hover:border-[#d8b84f] hover:bg-[#fff3c4]'
                    : isBusy
                      ? 'border-[#f3a6a6] bg-[#fff1f1] shadow-[0_1px_2px_rgba(180,35,24,0.08)] hover:border-[#e98b8b] hover:bg-[#ffe8e8]'
                      : slotData.isSelected
                        ? `cursor-grab border-[#94a3b8] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08)] active:cursor-grabbing ${isDragged ? 'opacity-45' : ''}`
                      : 'border-[#e2e8f0] bg-white hover:border-[#cbd5e1] hover:bg-[#f8fafc]'
                  }`}
                >
                  {!slotData.isSelected ? (
                    <button
                      type="button"
                      onClick={() => onOpenAuditoriumModal(dayIndex, slotIndex)}
                      className={`flex h-full w-full cursor-pointer items-center justify-center ${
                        isAlternatingAvailable
                          ? 'flex-col text-[10px] font-semibold leading-3 text-[#9a6700]'
                        : isBusy
                          ? 'flex-col text-[10px] font-semibold leading-3 text-[#b42318]'
                          : 'text-[#94a3b8] hover:text-[#64748b]'
                      }`}
                      aria-label={busyTitle ?? `Добавить размещение: ${day}, ${slot} пара`}
                    >
                      {teacherBusy.length > 0 ? <span>{isAlternatingAvailable ? 'препод через неделю' : 'препод занят'}</span> : null}
                      {roomBusy.length > 0 ? <span>аудитория занята</span> : null}
                      {studentBusy ? <span>студенты заняты: {studentBusy.busyStudentCount}</span> : null}
                      {!isBusy ? '+' : null}
                    </button>
                  ) : (
                    <div className="relative h-full">
                      {/* Кнопка удаления поверх */}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          onToggleSlot(dayIndex, slotIndex)
                        }}
                        className="absolute right-0.5 top-0 z-10 flex h-4 w-4 cursor-pointer items-center justify-center rounded text-[14px] font-normal leading-none text-[#94a3b8] transition-colors hover:bg-[#f1f5f9] hover:text-[#475569] focus:outline-none focus:ring-1 focus:ring-[#94a3b8]"
                        aria-label="Удалить размещение"
                        title="Удалить размещение"
                      >
                        ×
                      </button>
                      
                      {/* Основная область с названием аудитории */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenAuditoriumModal(dayIndex, slotIndex)
                        }}
                        className={`flex h-full w-full cursor-pointer items-center justify-center rounded-[3px] bg-transparent px-1 pr-4 hover:bg-[#f8fafc] focus:outline-none focus:ring-1 focus:ring-[#3b82b6] ${
                          isBusy ? 'text-[#b42318]' : 'text-[#020817]'
                        }`}
                        title={busyTitle ?? formatSlotSummary(slotData)}
                      >
                        <span className="line-clamp-2 text-center text-[11px] font-semibold leading-3">
                          {formatSlotSummary(slotData)}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
