'use client'

import Link from 'next/link'
import { useEffect, useId, useRef } from 'react'

import { isScheduleBoardSubgroup, SCHEDULE_BOARD_DAY_NAMES } from '@/lib/schedule-board-view'
import type { ScheduleBoardEvent } from '../types'

function formatDate(date: string | null): string {
  return date?.split('-').reverse().join('.') ?? ''
}

function getRepeatLabel(event: ScheduleBoardEvent): string | null {
  if (event.seriesSlotId == null || event.isManualOverride) return null
  if (event.skipWeeks === 1) {
    if (event.weekParity === 1) return 'Через неделю · верхняя неделя'
    if (event.weekParity === 2) return 'Через неделю · нижняя неделя'
    return 'Через неделю'
  }
  return event.skipWeeks > 1 ? `Раз в ${event.skipWeeks + 1} нед.` : 'Каждую неделю'
}

export default function ScheduleBoardLessonDetails({
  event,
  onClose
}: {
  event: ScheduleBoardEvent
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const close = () => {
    dialogRef.current?.close()
    onClose()
  }

  const day = SCHEDULE_BOARD_DAY_NAMES[event.dayOfWeek]
  const start = formatDate(event.scheduleRefs[0]?.lessonDate ?? event.firstLessonDate)
  const end = formatDate(event.scheduleRefs.at(-1)?.lessonDate ?? event.lastLessonDate)
  const dateRange = start && end && start !== end ? `${start} — ${end}` : start || end
  const occurrenceCount = event.scheduleRefs.length || event.occurrenceCount
  const teachers = event.teachers.map(({ name }) => name).join(', ') || event.teacherName
  const subgroups = event.audiences.filter(isScheduleBoardSubgroup)
  const audiences = new Set(event.audiences.filter((audience) => !isScheduleBoardSubgroup(audience)).map(({ name }) => name))
  const audienceNames = new Set(event.audiences.map(({ name }) => name))
  const groups = new Set((event.studyGroups ?? []).map(({ name }) => name).filter((name) => !audienceNames.has(name)))
  const repeat = getRepeatLabel(event)
  const details = [
    { label: 'Время', value: [day, `${event.startTime}–${event.endTime}`, event.pairNumber && `${event.pairNumber} пара`].filter(Boolean).join(' · ') },
    { label: start === end || !start || !end ? 'Дата' : 'Период', value: dateRange },
    { label: 'Повторение', value: repeat },
    { label: 'Проведений', value: occurrenceCount > 1 ? String(occurrenceCount) : null },
    { label: 'Аудитория', value: event.roomName || 'Не указана' },
    { label: 'Преподаватели', value: teachers || 'Не указаны' },
    { label: 'Состав слушателей', value: Array.from(audiences).join(', ') || (subgroups.length ? null : 'Не указан') },
    {
      label: subgroups.length === 1 ? 'Подгруппа' : 'Подгруппы',
      value: subgroups.map(({ name, subgroupParentName }) => subgroupParentName ? `${name} (группа ${subgroupParentName})` : name).join(', ')
    },
    { label: 'Учебные группы', value: Array.from(groups).join(', ') }
  ]

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg overflow-hidden rounded-lg border border-[#cbd5e1] bg-white p-0 text-[#0f172a] shadow-2xl backdrop:bg-[#0b2b50]/40"
    >
      <div className="flex max-h-[calc(100dvh_-_2rem)] flex-col">
        <header className="shrink-0 border-b border-[#dbe4ee] bg-[#fffdf2] px-5 py-4">
          <h2 id={titleId} className="break-words text-lg font-bold text-[#0b2b50]">
            {event.subjectName || 'Занятие'}
          </h2>
          {event.lessonType && <p className="mt-1 text-sm font-medium text-[#3b7fb3]">{event.lessonType}</p>}
        </header>
        <dl className="min-h-0 space-y-3 overflow-y-auto px-5 py-4 text-sm">
          {details.filter(({ value }) => value).map(({ label, value }) => (
            <div key={label} className="grid gap-1 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-[#52667b]">{label}</dt>
              <dd className="break-words font-medium">{value}</dd>
            </div>
          ))}
          {(event.isManualOverride || event.lockMask > 0) && (
            <div className="grid gap-1 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
              <dt className="text-[#52667b]">Статус</dt>
              <dd className="font-medium">
                {[event.isManualOverride && 'Изменено вручную', event.lockMask > 0 && 'Размещение закреплено'].filter(Boolean).join(' · ')}
              </dd>
            </div>
          )}
        </dl>
        <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-[#dbe4ee] bg-[#f8fafc] px-5 py-3">
          <button
            type="button"
            onClick={close}
            className="rounded-md border border-[#c4d2e0] bg-white px-3 py-2 text-sm font-semibold text-[#334155] hover:bg-[#eef4fa] focus-visible:outline-2 focus-visible:outline-[#3b82b6]"
          >
            Закрыть
          </button>
          <Link
            href={`/schedule/series/${event.seriesId}?from=board`}
            className="rounded-md bg-[#3077ad] px-3 py-2 text-sm font-semibold text-white hover:bg-[#256393] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b82b6]"
          >
            Открыть редактор
          </Link>
        </footer>
      </div>
    </dialog>
  )
}
