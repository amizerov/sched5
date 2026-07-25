'use client'

import Link from 'next/link'
import { type DragEvent, type MouseEvent, useMemo, useRef, useState } from 'react'

import {
  buildScheduleBoardColumns,
  eventColumnKeys,
  type ScheduleBoardColumn
} from '@/lib/schedule-board-view'
import type {
  ScheduleBoardAudience,
  ScheduleBoardEvent,
  ScheduleBoardTimeSlot,
  ScheduleBoardView
} from '../types'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const FALLBACK_TIMES: ScheduleBoardTimeSlot[] = [
  { pairNumber: 1, startTime: '08:30', endTime: '10:00' },
  { pairNumber: 2, startTime: '10:15', endTime: '11:45' },
  { pairNumber: 3, startTime: '12:00', endTime: '13:30' },
  { pairNumber: 4, startTime: '14:15', endTime: '15:45' },
  { pairNumber: 5, startTime: '16:00', endTime: '17:30' },
  { pairNumber: 6, startTime: '17:45', endTime: '19:15' }
]

const EMPTY_TITLES: Record<ScheduleBoardView, { title: string; description: string }> = {
  audiences: {
    title: 'Нет серий с составами',
    description: 'Для рабочего расписания не найдены размещённые серии, связанные с сохранёнными составами.'
  },
  rooms: {
    title: 'Нет занятий с аудиториями',
    description: 'В рабочем расписании пока нет фактических занятий для представления по аудиториям.'
  },
  teachers: {
    title: 'Нет занятий с преподавателями',
    description: 'В рабочем расписании пока нет фактических занятий для представления по преподавателям.'
  }
}

function cellKey(dayOfWeek: number, pairNumber: number, columnKey: string): string {
  return `${dayOfWeek}:${pairNumber}:${columnKey}`
}

function compactNames(values: string[]): string {
  if (values.length <= 2) return values.join(', ')
  return `${values.slice(0, 2).join(', ')} и ещё ${values.length - 2}`
}

function roomLabel(value: string | null): string {
  if (!value) return 'аудитория не указана'
  return /^ауд(?:\.|\s)/i.test(value.trim()) ? value.trim() : `ауд. ${value.trim()}`
}

function ScheduleBoardEventCard({
  event,
  conflict,
  presentation,
  view,
  dragKey,
  onDragStart,
  onDragEnd
}: {
  event: ScheduleBoardEvent
  conflict: boolean
  presentation: boolean
  view: ScheduleBoardView
  dragKey: string
  onDragStart?: (event: ScheduleBoardEvent, dragKey: string) => void
  onDragEnd?: () => void
}) {
  const suppressClickAfterDragRef = useRef(false)
  const audienceNames = event.audiences.map((audience) => audience.name)
  const teacherNames = event.teachers.map((teacher) => teacher.name)
  const content = (
    <div className={`rounded-md border bg-white px-2.5 py-2 shadow-sm transition-colors ${!presentation ? 'cursor-grab active:cursor-grabbing' : ''} ${conflict ? 'border-[#e99696] bg-[#fff6f6]' : 'border-[#c9d8e6] hover:border-[#5793bd] hover:bg-[#f7fbff]'}`}>
      <div className="line-clamp-2 text-sm font-semibold leading-4 text-[#0b2b50]">{event.subjectName || 'Без названия'}</div>
      <div className="mt-1 text-xs font-medium text-[#3b7fb3]">{event.lessonType}</div>
      {view !== 'audiences' ? (
        <div className="mt-1 truncate text-xs text-[#475569]" title={audienceNames.join(', ')}>
          {audienceNames.length ? compactNames(audienceNames) : 'состав не указан'}
        </div>
      ) : null}
      {view !== 'rooms' ? (
        <div className="mt-1 truncate text-xs text-[#475569]">{roomLabel(event.roomName)}</div>
      ) : null}
      {view !== 'teachers' ? (
        <div className="truncate text-xs text-[#475569]" title={teacherNames.join(', ')}>
          {teacherNames.length ? compactNames(teacherNames) : 'преподаватель не указан'}
        </div>
      ) : null}
      {event.isManualOverride ? <div className="mt-1 text-[11px] font-semibold text-[#9a6700]">Изменено вручную</div> : null}
      {event.lockMask > 0 ? <div className="mt-1 text-[11px] font-semibold text-[#475569]">Размещение закреплено</div> : null}
      {conflict ? <div className="mt-1 text-[11px] font-semibold text-[#b42318]">Ресурс занят одновременно</div> : null}
    </div>
  )

  if (presentation) return content
  return (
    <Link
      href={`/schedule/series/${event.seriesId}`}
      draggable
      onDragStart={(dragEvent) => {
        suppressClickAfterDragRef.current = true
        dragEvent.dataTransfer.effectAllowed = 'move'
        dragEvent.dataTransfer.setData('text/plain', String(event.scheduleId))
        onDragStart?.(event, dragKey)
      }}
      onDragEnd={() => {
        onDragEnd?.()
        window.setTimeout(() => {
          suppressClickAfterDragRef.current = false
        }, 0)
      }}
      onClick={(clickEvent: MouseEvent<HTMLAnchorElement>) => {
        if (suppressClickAfterDragRef.current) {
          clickEvent.preventDefault()
          suppressClickAfterDragRef.current = false
          return
        }
        clickEvent.currentTarget.blur()
      }}
      className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82b6]"
    >
      {content}
    </Link>
  )
}

function ColumnHeader({ column }: { column: ScheduleBoardColumn }) {
  return (
    <th className="sticky top-0 z-20 h-[68px] w-[240px] min-w-[240px] border-b border-r border-[#cbd5e1] bg-[#fffdf5] px-3 py-2 align-middle">
      <div className={`truncate text-sm font-bold ${column.missing ? 'text-[#9a6700]' : 'text-[#0b2b50]'}`} title={column.name}>
        {column.name}
      </div>
      {column.subtitle ? <div className="mt-0.5 text-xs font-normal text-[#64748b]">{column.subtitle}</div> : null}
    </th>
  )
}

export default function ScheduleBoardGrid({
  audiences,
  events,
  timeSlots,
  view,
  presentation,
  onMoveEvent
}: {
  audiences: ScheduleBoardAudience[]
  events: ScheduleBoardEvent[]
  timeSlots: ScheduleBoardTimeSlot[]
  view: ScheduleBoardView
  presentation: boolean
  onMoveEvent?: (
    event: ScheduleBoardEvent,
    target: {
      dayOfWeek: number
      pairNumber: number
      startTime: string
      endTime: string
      column: ScheduleBoardColumn
    }
  ) => Promise<void> | void
}) {
  const [dragged, setDragged] = useState<{ event: ScheduleBoardEvent; key: string } | null>(null)
  const [activeDropKey, setActiveDropKey] = useState<string | null>(null)
  const slots = timeSlots.length ? timeSlots : FALLBACK_TIMES
  const columns = useMemo(
    () => buildScheduleBoardColumns(view, audiences, events),
    [audiences, events, view]
  )
  const eventsByCell = useMemo(() => {
    const index = new Map<string, ScheduleBoardEvent[]>()
    for (const event of events) {
      for (const columnKey of eventColumnKeys(event, view)) {
        const key = cellKey(event.dayOfWeek, event.pairNumber, columnKey)
        const list = index.get(key) ?? []
        list.push(event)
        index.set(key, list)
      }
    }
    return index
  }, [events, view])

  const canDrop = (event: ScheduleBoardEvent, column: ScheduleBoardColumn) => {
    if (presentation) return false
    if (view === 'rooms') return !column.missing
    return eventColumnKeys(event, view).includes(column.key)
  }

  const handleDragOver = (
    dragEvent: DragEvent<HTMLTableCellElement>,
    event: ScheduleBoardEvent | null,
    column: ScheduleBoardColumn,
    key: string
  ) => {
    if (!event || !canDrop(event, column)) return
    dragEvent.preventDefault()
    dragEvent.dataTransfer.dropEffect = 'move'
    setActiveDropKey(key)
  }

  if (!columns.length) {
    const empty = EMPTY_TITLES[view]
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[#f8fafc] p-8 text-center">
        <div>
          <h2 className="text-lg font-semibold text-[#0b2b50]">{empty.title}</h2>
          <p className="mt-1 text-sm text-[#64748b]">{empty.description}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-[#eef3f7]">
      <table className="min-w-max border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 h-[68px] w-[155px] min-w-[155px] border-b border-r border-[#cbd5e1] bg-[#fffdf5] px-3 text-xs font-semibold uppercase text-[#64748b] shadow-[2px_0_3px_rgba(15,23,42,0.06)]">
              День / пара
            </th>
            {columns.map((column) => <ColumnHeader key={column.key} column={column} />)}
          </tr>
        </thead>
        <tbody>
          {DAY_NAMES.flatMap((dayName, dayOfWeek) => slots.map((slot) => (
            <tr key={`${dayOfWeek}-${slot.pairNumber}`}>
              <th className="sticky left-0 z-10 h-[116px] w-[155px] min-w-[155px] border-b border-r border-[#cbd5e1] bg-[#fffdf8] px-3 py-2 align-top shadow-[2px_0_3px_rgba(15,23,42,0.06)]">
                <div className="text-sm font-semibold text-[#0b2b50]">{dayName}</div>
                <div className="mt-1 text-sm text-[#334155]">{slot.pairNumber} пара</div>
                <div className="mt-0.5 text-xs font-normal text-[#64748b]">{slot.startTime}–{slot.endTime}</div>
              </th>
              {columns.map((column) => {
                const cellEvents = eventsByCell.get(cellKey(dayOfWeek, slot.pairNumber, column.key)) ?? []
                const conflict = !column.missing && cellEvents.length > 1
                const key = cellKey(dayOfWeek, slot.pairNumber, column.key)
                const isActiveDrop = activeDropKey === key && dragged && canDrop(dragged.event, column)
                return (
                  <td
                    key={column.key}
                    onDragOver={(dragEvent) => handleDragOver(dragEvent, dragged?.event ?? null, column, key)}
                    onDragLeave={() => setActiveDropKey((current) => current === key ? null : current)}
                    onDrop={(dropEvent) => {
                      if (!dragged || !canDrop(dragged.event, column)) return
                      dropEvent.preventDefault()
                      setActiveDropKey(null)
                      void onMoveEvent?.(dragged.event, {
                        dayOfWeek,
                        pairNumber: slot.pairNumber,
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        column
                      })
                    }}
                    className={`h-[116px] w-[240px] min-w-[240px] border-b border-r border-[#d8e1e9] p-1.5 align-top transition-colors ${isActiveDrop ? 'bg-[#e6f2fb] ring-2 ring-inset ring-[#3b82b6]' : conflict ? 'bg-[#fff0f0]' : 'bg-white/80'}`}
                  >
                    <div className="flex flex-col gap-1.5">
                      {cellEvents.map((event) => (
                        <ScheduleBoardEventCard
                          key={`${event.scheduleId}-${event.seriesId}-${column.key}-${event.dayOfWeek}-${event.pairNumber}`}
                          event={event}
                          conflict={conflict}
                          presentation={presentation}
                          view={view}
                          dragKey={`${event.scheduleId}:${column.key}`}
                          onDragStart={(nextEvent, dragKey) => setDragged({ event: nextEvent, key: dragKey })}
                          onDragEnd={() => {
                            setDragged(null)
                            setActiveDropKey(null)
                          }}
                        />
                      ))}
                    </div>
                  </td>
                )
              })}
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  )
}
