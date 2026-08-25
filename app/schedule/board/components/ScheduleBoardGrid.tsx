'use client'

import Link from 'next/link'
import {
  type DragEvent,
  type MouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import {
  buildScheduleBoardColumns,
  eventColumnKeys,
  type ScheduleBoardColumn
} from '@/lib/schedule-board-view'
import type { ScheduleBoardUnassignedItem } from '@/lib/schedule-board-unassigned'
import type {
  ScheduleBoardAudience,
  ScheduleBoardEvent,
  ScheduleBoardMoveAlternative,
  ScheduleBoardMovePreview,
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

type ScheduleBoardDropTarget = {
  dayOfWeek: number
  pairNumber: number
  startTime: string
  endTime: string
  column: ScheduleBoardColumn
}

type DropPreview = {
  key: string
  status: 'checking' | 'allowed' | 'blocked'
  message: string
  alternatives: ScheduleBoardMoveAlternative[]
}

type ScheduleBoardDragSource =
  | { kind: 'event'; event: ScheduleBoardEvent; key: string }
  | { kind: 'unassigned'; item: ScheduleBoardUnassignedItem; key: string }

function visiblePreviewAlternatives(
  alternatives: ScheduleBoardMoveAlternative[]
): ScheduleBoardMoveAlternative[] {
  const firstTime = alternatives.find((alternative) => alternative.kind === 'time')
  const firstRoom = alternatives.find((alternative) => alternative.kind === 'room')
  if (firstRoom) return [firstTime, firstRoom].filter(Boolean) as ScheduleBoardMoveAlternative[]
  return alternatives.slice(0, 2)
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
  const canDrag = event.seriesSlotId != null && !event.isManualOverride && event.lockMask <= 0
  const audienceNames = event.audiences.map((audience) => audience.name)
  const teacherNames = event.teachers.map((teacher) => teacher.name)
  const content = (
    <div className={`rounded-md border bg-white px-2.5 py-2 shadow-sm transition-colors ${!presentation && canDrag ? 'cursor-grab active:cursor-grabbing' : ''} ${conflict ? 'border-[#e99696] bg-[#fff6f6]' : 'border-[#c9d8e6] hover:border-[#5793bd] hover:bg-[#f7fbff]'}`}>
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
      {event.pairNumber == null ? <div className="mt-1 text-[11px] font-semibold text-[#1769aa]">{event.startTime}–{event.endTime}</div> : null}
      {conflict ? <div className="mt-1 text-[11px] font-semibold text-[#b42318]">Ресурс занят одновременно</div> : null}
    </div>
  )

  if (presentation) return content
  return (
    <Link
      href={`/schedule/series/${event.seriesId}`}
      draggable={canDrag}
      onDragStart={(dragEvent) => {
        if (!canDrag) {
          dragEvent.preventDefault()
          return
        }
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
  unassignedItems,
  draggedUnassignedItem,
  timeSlots,
  view,
  presentation,
  onPreviewMove,
  onMoveEvent,
  onPreviewPlaceSeries,
  onPlaceSeries
}: {
  audiences: ScheduleBoardAudience[]
  events: ScheduleBoardEvent[]
  unassignedItems: ScheduleBoardUnassignedItem[]
  draggedUnassignedItem: ScheduleBoardUnassignedItem | null
  timeSlots: ScheduleBoardTimeSlot[]
  view: ScheduleBoardView
  presentation: boolean
  onPreviewMove?: (
    event: ScheduleBoardEvent,
    target: ScheduleBoardDropTarget
  ) => Promise<ScheduleBoardMovePreview>
  onMoveEvent?: (
    event: ScheduleBoardEvent,
    target: ScheduleBoardDropTarget
  ) => Promise<void> | void
  onPreviewPlaceSeries?: (
    item: ScheduleBoardUnassignedItem,
    target: ScheduleBoardDropTarget
  ) => Promise<ScheduleBoardMovePreview>
  onPlaceSeries?: (
    item: ScheduleBoardUnassignedItem,
    target: ScheduleBoardDropTarget
  ) => Promise<void> | void
}) {
  const [dragged, setDragged] = useState<{ event: ScheduleBoardEvent; key: string } | null>(null)
  const [activeDropKey, setActiveDropKey] = useState<string | null>(null)
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null)
  const previewCacheRef = useRef(new Map<string, ScheduleBoardMovePreview>())
  const previewTimerRef = useRef<number | null>(null)
  const previewRequestRef = useRef(0)
  const slots = timeSlots.length ? timeSlots : FALLBACK_TIMES
  const columns = useMemo(
    () => buildScheduleBoardColumns(view, audiences, events, unassignedItems),
    [audiences, events, unassignedItems, view]
  )
  const activeDragged: ScheduleBoardDragSource | null = dragged
    ? { kind: 'event', event: dragged.event, key: dragged.key }
    : draggedUnassignedItem
      ? { kind: 'unassigned', item: draggedUnassignedItem, key: draggedUnassignedItem.key }
      : null
  const eventsByCell = useMemo(() => {
    const index = new Map<string, ScheduleBoardEvent[]>()
    for (const event of events) {
      if (event.pairNumber == null) continue
      for (const columnKey of eventColumnKeys(event, view)) {
        const key = cellKey(event.dayOfWeek, event.pairNumber, columnKey)
        const list = index.get(key) ?? []
        list.push(event)
        index.set(key, list)
      }
    }
    return index
  }, [events, view])
  const freeEventsByCell = useMemo(() => {
    const index = new Map<string, ScheduleBoardEvent[]>()
    for (const event of events) {
      if (event.pairNumber != null) continue
      for (const columnKey of eventColumnKeys(event, view)) {
        const key = `${event.dayOfWeek}:free:${columnKey}`
        const list = index.get(key) ?? []
        list.push(event)
        index.set(key, list)
      }
    }
    return index
  }, [events, view])
  useEffect(() => () => {
    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current)
    }
    previewRequestRef.current += 1
  }, [])

  useEffect(() => {
    if (dragged || draggedUnassignedItem) return
    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current)
      previewTimerRef.current = null
    }
    previewRequestRef.current += 1
    setActiveDropKey(null)
    setDropPreview(null)
  }, [dragged, draggedUnassignedItem])

  const structuralDropIssue = (
    source: ScheduleBoardDragSource,
    column: ScheduleBoardColumn,
    target?: ScheduleBoardDropTarget
  ): string | null => {
    if (presentation) return 'В режиме просмотра перенос отключён.'
    if (source.kind === 'unassigned') {
      if (source.item.status === 'blocked') {
        return source.item.reason || 'Сначала заполните обязательные данные серии.'
      }
      if (view === 'rooms') {
        return column.missing ? 'Выберите колонку конкретной аудитории.' : null
      }
      if (view === 'audiences') {
        return column.audienceId && source.item.audienceIds.includes(column.audienceId)
          ? null
          : 'Перетащите серию в колонку одного из её составов слушателей.'
      }
      return column.teacherId && source.item.teacherIds.includes(column.teacherId)
        ? null
        : 'Перетащите серию в колонку одного из её преподавателей.'
    }

    const event = source.event
    if (
      target
      && event.dayOfWeek === target.dayOfWeek
      && event.pairNumber === target.pairNumber
      && eventColumnKeys(event, view).includes(column.key)
    ) {
      return 'Занятие уже находится в этой ячейке. Сохранение не требуется.'
    }
    if (view === 'rooms') {
      return column.missing ? 'Выберите колонку конкретной аудитории.' : null
    }
    if (eventColumnKeys(event, view).includes(column.key)) return null
    return view === 'teachers'
      ? 'В этом разрезе перенос не меняет преподавателя. Перенесите карточку внутри колонки текущего преподавателя.'
      : 'В этом разрезе перенос не меняет состав слушателей. Перенесите карточку внутри колонки текущего состава.'
  }

  const clearPreview = () => {
    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current)
      previewTimerRef.current = null
    }
    previewRequestRef.current += 1
    setActiveDropKey(null)
    setDropPreview(null)
  }

  const startPreview = (
    source: ScheduleBoardDragSource,
    column: ScheduleBoardColumn,
    key: string,
    target: ScheduleBoardDropTarget
  ) => {
    // Drag events bubble from cards and from the preview layer. Do not restart
    // the same delayed server check on every nested dragenter: otherwise the
    // 250 ms timer can be postponed indefinitely and the cell never turns green.
    if (activeDropKey === key && dropPreview?.key === key) return

    setActiveDropKey(key)
    const structuralIssue = structuralDropIssue(source, column, target)
    if (structuralIssue) {
      setDropPreview({ key, status: 'blocked', message: structuralIssue, alternatives: [] })
      return
    }

    const sourceKey = source.kind === 'event'
      ? `${source.event.seriesId}:${source.event.scheduleRefs.map((ref) => `${ref.id}:${ref.rowVersion}`).join(',')}`
      : `unassigned:${source.item.seriesId}`
    const cacheKey = `${view}:${sourceKey}:${key}`
    const cached = previewCacheRef.current.get(cacheKey)
    if (cached) {
      setDropPreview({
        key,
        status: cached.allowed ? 'allowed' : 'blocked',
        message: cached.message,
        alternatives: cached.alternatives
      })
      return
    }

    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current)
    }
    const requestId = previewRequestRef.current + 1
    previewRequestRef.current = requestId
    setDropPreview({ key, status: 'checking', message: 'Проверка ограничений…', alternatives: [] })
    previewTimerRef.current = window.setTimeout(() => {
      previewTimerRef.current = null
      void (async () => {
        let result: ScheduleBoardMovePreview
        try {
          if (source.kind === 'event') {
            result = onPreviewMove
              ? await onPreviewMove(source.event, target)
              : { allowed: true, message: 'Можно перенести: конфликтов не найдено.', alternatives: [] }
          } else {
            result = onPreviewPlaceSeries
              ? await onPreviewPlaceSeries(source.item, target)
              : { allowed: false, message: 'Размещение серии недоступно.', alternatives: [] }
          }
        } catch (error) {
          result = {
            allowed: false,
            message: error instanceof Error ? error.message : 'Не удалось проверить целевую ячейку.',
            alternatives: []
          }
        }
        if (previewRequestRef.current !== requestId) return
        previewCacheRef.current.set(cacheKey, result)
        setDropPreview({
          key,
          status: result.allowed ? 'allowed' : 'blocked',
          message: result.message,
          alternatives: result.alternatives
        })
      })()
    }, 250)
  }

  const handleDragOver = (
    dragEvent: DragEvent<HTMLTableCellElement>,
    source: ScheduleBoardDragSource | null,
    column: ScheduleBoardColumn,
    key: string,
    target: ScheduleBoardDropTarget
  ) => {
    if (!source) return
    dragEvent.preventDefault()
    dragEvent.dataTransfer.dropEffect =
      structuralDropIssue(source, column, target) == null
      && dropPreview?.key === key
      && dropPreview.status === 'allowed'
        ? 'move'
        : 'none'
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
          {DAY_NAMES.flatMap((dayName, dayOfWeek) => {
            const dayEvents = events.filter((event) => event.dayOfWeek === dayOfWeek && event.pairNumber == null)
            if (dayEvents.length === 0) return []
            return [(
              <tr key={`${dayOfWeek}-outside-pairs`}>
                <th className="sticky left-0 z-10 h-[116px] w-[155px] min-w-[155px] border-b border-r border-[#cbd5e1] bg-[#f4f8fc] px-3 py-2 align-top shadow-[2px_0_3px_rgba(15,23,42,0.06)]">
                  <div className="text-sm font-semibold text-[#0b2b50]">{dayName}</div>
                  <div className="mt-1 text-xs font-medium text-[#416986]">Вне пар</div>
                </th>
                {columns.map((column) => {
                  const cellEvents = freeEventsByCell.get(`${dayOfWeek}:free:${column.key}`) ?? []
                  const conflict = cellEvents.length > 1
                  return (
                    <td key={column.key} className={`h-[116px] min-w-[240px] border-b border-r border-[#cbd5e1] p-1.5 align-top ${conflict ? 'bg-[#fff1f1]' : 'bg-[#f8fbfe]'}`}>
                      <div className="flex flex-col gap-1.5">
                        {cellEvents.map((event) => (
                          <ScheduleBoardEventCard
                            key={`${event.scheduleId}-${event.seriesId}-${column.key}-${event.startTime}-${event.endTime}`}
                            event={event}
                            conflict={conflict}
                            presentation={presentation}
                            view={view}
                            dragKey={`${event.scheduleId}:${column.key}:free`}
                            onDragStart={(nextEvent, dragKey) => {
                              previewCacheRef.current.clear()
                              clearPreview()
                              setDragged({ event: nextEvent, key: dragKey })
                            }}
                            onDragEnd={() => {
                              setDragged(null)
                              clearPreview()
                            }}
                          />
                        ))}
                      </div>
                    </td>
                  )
                })}
              </tr>
            )]
          })}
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
                const target: ScheduleBoardDropTarget = {
                  dayOfWeek,
                  pairNumber: slot.pairNumber,
                  startTime: slot.startTime,
                  endTime: slot.endTime,
                  column
                }
                const cellPreview = activeDropKey === key && dropPreview?.key === key
                  ? dropPreview
                  : null
                const previewAlternatives = cellPreview
                  ? visiblePreviewAlternatives(cellPreview.alternatives)
                  : []
                return (
                  <td
                    key={column.key}
                    onDragEnter={(dragEvent) => {
                      if (!activeDragged) return
                      dragEvent.preventDefault()
                      startPreview(activeDragged, column, key, target)
                    }}
                    onDragOver={(dragEvent) => handleDragOver(
                      dragEvent,
                      activeDragged,
                      column,
                      key,
                      target
                    )}
                    onDrop={(dropEvent) => {
                      if (!activeDragged) return
                      dropEvent.preventDefault()
                      if (dropPreview?.key !== key || dropPreview.status !== 'allowed') return
                      clearPreview()
                      if (activeDragged.kind === 'event') {
                        void onMoveEvent?.(activeDragged.event, target)
                      } else {
                        void onPlaceSeries?.(activeDragged.item, target)
                      }
                    }}
                    className={`relative h-[116px] w-[240px] min-w-[240px] border-b border-r border-[#d8e1e9] p-1.5 align-top transition-colors ${
                      cellPreview?.status === 'allowed'
                        ? 'bg-[#eaf8ef] ring-2 ring-inset ring-[#2f855a]'
                        : cellPreview?.status === 'blocked'
                          ? 'bg-[#fff1f2] ring-2 ring-inset ring-[#dc2626]'
                          : cellPreview?.status === 'checking'
                            ? 'bg-[#fff8df] ring-2 ring-inset ring-[#d69e2e]'
                            : conflict
                              ? 'bg-[#fff0f0]'
                              : 'bg-white/80'
                    }`}
                  >
                    {cellPreview ? (
                      <div
                        role="status"
                        title={[
                          cellPreview.message,
                          ...cellPreview.alternatives.map((alternative) => (
                            `${alternative.kind === 'time' ? 'Время' : 'Аудитория'}: ${alternative.label}`
                          ))
                        ].join('\n')}
                        className={`pointer-events-none absolute inset-x-1.5 top-1.5 z-20 max-h-[108px] overflow-hidden rounded-md border px-2 py-1.5 text-[11px] font-semibold leading-4 shadow-sm ${
                          cellPreview.status === 'allowed'
                            ? 'border-[#86c89a] bg-[#f0fff4] text-[#166534]'
                            : cellPreview.status === 'blocked'
                              ? 'border-[#f0a4a4] bg-[#fff7f7] text-[#b42318]'
                              : 'border-[#e7c76a] bg-[#fffdf0] text-[#8a5a00]'
                        }`}
                      >
                        <div className={previewAlternatives.length ? 'line-clamp-2' : 'line-clamp-3'}>
                          {cellPreview.message}
                        </div>
                        {previewAlternatives.length ? (
                          <div className="mt-1 border-t border-current/15 pt-1 font-medium text-[#0b2b50]">
                            <div className="font-semibold text-[#475569]">Допустимые варианты:</div>
                            {previewAlternatives.map((alternative) => (
                              <div
                                key={`${alternative.kind}:${alternative.label}`}
                                className="truncate"
                              >
                                <span className={alternative.kind === 'time' ? 'text-[#166534]' : 'text-[#2563a5]'}>
                                  {alternative.kind === 'time' ? 'Время' : 'Аудитория'}:
                                </span>{' '}
                                {alternative.label}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    <div className={`flex flex-col gap-1.5 ${cellPreview ? 'opacity-35' : ''}`}>
                      {cellEvents.map((event) => (
                        <ScheduleBoardEventCard
                          key={`${event.scheduleId}-${event.seriesId}-${column.key}-${event.dayOfWeek}-${event.pairNumber}`}
                          event={event}
                          conflict={conflict}
                          presentation={presentation}
                          view={view}
                          dragKey={`${event.scheduleId}:${column.key}`}
                          onDragStart={(nextEvent, dragKey) => {
                            previewCacheRef.current.clear()
                            clearPreview()
                            setDragged({ event: nextEvent, key: dragKey })
                          }}
                          onDragEnd={() => {
                            setDragged(null)
                            clearPreview()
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
