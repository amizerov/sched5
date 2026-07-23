'use client'

import Link from 'next/link'
import { useMemo } from 'react'

import type { ScheduleBoardAudience, ScheduleBoardEvent, ScheduleBoardTimeSlot } from '../types'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота']
const FALLBACK_TIMES: ScheduleBoardTimeSlot[] = [
  { pairNumber: 1, startTime: '08:30', endTime: '10:00' },
  { pairNumber: 2, startTime: '10:15', endTime: '11:45' },
  { pairNumber: 3, startTime: '12:00', endTime: '13:30' },
  { pairNumber: 4, startTime: '14:15', endTime: '15:45' },
  { pairNumber: 5, startTime: '16:00', endTime: '17:30' },
  { pairNumber: 6, startTime: '17:45', endTime: '19:15' }
]

function cellKey(dayOfWeek: number, pairNumber: number, audienceId: number): string {
  return `${dayOfWeek}:${pairNumber}:${audienceId}`
}

function ScheduleBoardEventCard({ event, conflict, presentation }: {
  event: ScheduleBoardEvent
  conflict: boolean
  presentation: boolean
}) {
  const content = (
    <div className={`rounded-md border bg-white px-2.5 py-2 shadow-sm transition-colors ${conflict ? 'border-[#e99696] bg-[#fff6f6]' : 'border-[#c9d8e6] hover:border-[#5793bd] hover:bg-[#f7fbff]'}`}>
      <div className="line-clamp-2 text-sm font-semibold leading-4 text-[#0b2b50]">{event.subjectName || 'Без названия'}</div>
      <div className="mt-1 text-xs font-medium text-[#3b7fb3]">{event.lessonType}</div>
      <div className="mt-1 truncate text-xs text-[#475569]">{event.roomName ? `ауд. ${event.roomName}` : 'аудитория не указана'}</div>
      <div className="truncate text-xs text-[#475569]">{event.teacherName || 'преподаватель не указан'}</div>
      {event.isManualOverride ? <div className="mt-1 text-[11px] font-semibold text-[#9a6700]">Изменено вручную</div> : null}
      {event.lockMask > 0 ? <div className="mt-1 text-[11px] font-semibold text-[#475569]">Размещение закреплено</div> : null}
      {conflict ? <div className="mt-1 text-[11px] font-semibold text-[#b42318]">Возможный конфликт</div> : null}
    </div>
  )

  if (presentation) return content
  return <Link href={`/schedule/series/${event.seriesId}`} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82b6]">{content}</Link>
}

export default function ScheduleBoardGrid({ audiences, events, timeSlots, presentation }: {
  audiences: ScheduleBoardAudience[]
  events: ScheduleBoardEvent[]
  timeSlots: ScheduleBoardTimeSlot[]
  presentation: boolean
}) {
  const slots = timeSlots.length ? timeSlots : FALLBACK_TIMES
  const eventsByCell = useMemo(() => {
    const index = new Map<string, ScheduleBoardEvent[]>()
    for (const event of events) {
      const key = cellKey(event.dayOfWeek, event.pairNumber, event.audienceId)
      const list = index.get(key) ?? []
      list.push(event)
      index.set(key, list)
    }
    return index
  }, [events])

  if (!audiences.length) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[#f8fafc] p-8 text-center">
        <div>
          <h2 className="text-lg font-semibold text-[#0b2b50]">Нет серий с составами</h2>
          <p className="mt-1 text-sm text-[#64748b]">Для выбранного периода не найдены размещённые серии, связанные с сохранёнными составами.</p>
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
            {audiences.map((audience) => (
              <th key={audience.id} className="sticky top-0 z-20 h-[68px] w-[240px] min-w-[240px] border-b border-r border-[#cbd5e1] bg-[#fffdf5] px-3 py-2 align-middle">
                <div className="truncate text-sm font-bold text-[#0b2b50]" title={audience.name}>{audience.name}</div>
                <div className="mt-0.5 text-xs font-normal text-[#64748b]">{audience.studentCount} студентов</div>
              </th>
            ))}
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
              {audiences.map((audience) => {
                const cellEvents = eventsByCell.get(cellKey(dayOfWeek, slot.pairNumber, audience.id)) ?? []
                const conflict = cellEvents.length > 1
                return (
                  <td key={audience.id} className={`h-[116px] w-[240px] min-w-[240px] border-b border-r border-[#d8e1e9] p-1.5 align-top ${conflict ? 'bg-[#fff0f0]' : 'bg-white/80'}`}>
                    <div className="flex flex-col gap-1.5">
                      {cellEvents.map((event) => (
                        <ScheduleBoardEventCard key={`${event.scheduleId}-${event.seriesId}-${event.audienceId}-${event.dayOfWeek}-${event.pairNumber}`} event={event} conflict={conflict} presentation={presentation} />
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
