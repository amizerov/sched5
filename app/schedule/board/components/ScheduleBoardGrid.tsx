'use client'

import {
  type DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'

import {
  buildScheduleBoardColumns,
  eventColumnKeys,
  SCHEDULE_BOARD_DAY_NAMES,
  scheduleBoardEventSpans,
  type ScheduleBoardColumn
} from '@/lib/schedule-board-view'
import {
  buildScheduleBoardLaneLayout,
  buildScheduleBoardTimeline,
  resolveScheduleBoardGuideAtPosition,
  scheduleBoardIntervalsOverlap,
  scheduleBoardTimeGeometry
} from '@/lib/schedule-board-absolute-layout'
import type { ScheduleBoardUnassignedItem } from '@/lib/schedule-board-unassigned'
import { compactTeacherName } from '@/lib/teacher-display-name'
import type {
  ScheduleBoardAudience,
  ScheduleBoardEvent,
  ScheduleBoardMoveAlternative,
  ScheduleBoardMovePreview,
  ScheduleBoardTimeSlot,
  ScheduleBoardStudyGroup,
  ScheduleBoardView
} from '../types'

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
    title: 'Нет занятий с учебными группами',
    description: 'Для рабочего расписания не найдены размещённые занятия, связанные с учебными группами.'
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

function cellKey(dayOfWeek: number, columnKey: string): string {
  return `${dayOfWeek}:${columnKey}`
}

type ScheduleBoardDropTarget = {
  dayOfWeek: number
  pairNumber: number
  startTime: string
  endTime: string
  column: ScheduleBoardColumn
}

type ResolvedScheduleBoardDropTarget = {
  key: string
  target: ScheduleBoardDropTarget
}

type DropPreview = {
  key: string
  status: 'checking' | 'allowed' | 'blocked'
  message: string
  hasCapacityWarning?: boolean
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

type ParityDisplayItem = {
  event: ScheduleBoardEvent
  alternate: ScheduleBoardEvent | null
}

function alternatingWeek(event: ScheduleBoardEvent): number {
  return event.skipWeeks === 1 && !event.isManualOverride ? event.weekParity : 0
}

function groupParityEvents(events: ScheduleBoardEvent[], spans: Map<number, number>): ParityDisplayItem[] {
  const used = new Set<number>()
  return events.flatMap((event): ParityDisplayItem[] => {
    if (used.has(event.scheduleId)) return []
    if (alternatingWeek(event) !== 0) {
      const alternate = events.find((candidate) =>
        candidate.scheduleId !== event.scheduleId
        && !used.has(candidate.scheduleId)
        && alternatingWeek(candidate) === 3 - event.weekParity
        && spans.get(candidate.scheduleId) === spans.get(event.scheduleId)
        && candidate.startTime === event.startTime
        && candidate.endTime === event.endTime
      ) ?? null
      if (alternate) {
        used.add(event.scheduleId)
        used.add(alternate.scheduleId)
        return [{ event: event.weekParity === 1 ? event : alternate, alternate: event.weekParity === 1 ? alternate : event }]
      }
    }
    used.add(event.scheduleId)
    return [{ event, alternate: null }]
  })
}

function ScheduleBoardEventCard({
  event,
  conflict,
  presentation,
  view,
  dragKey,
  onOpenDetails,
  onDragStart,
  onDragEnd,
  weekHalf,
  linkedHighlight,
  spansGroups
}: {
  event: ScheduleBoardEvent
  conflict: boolean
  presentation: boolean
  view: ScheduleBoardView
  dragKey: string
  onOpenDetails?: (event: ScheduleBoardEvent) => void
  onDragStart?: (event: ScheduleBoardEvent, dragKey: string) => void
  onDragEnd?: () => void
  weekHalf?: number
  linkedHighlight?: boolean
  spansGroups: boolean
}) {
  const suppressClickAfterDragRef = useRef(false)
  const canDrag = event.seriesSlotId != null && !event.isManualOverride && event.lockMask <= 0
  const audienceNames = event.audiences.map((audience) => audience.name)
  const teacherNames = event.teachers.map((teacher) => teacher.name)
  const streamNames = view === 'audiences' ? event.audiences
    .filter((audience) => audience.audienceType === 'stream')
    .map((audience) => audience.name) : []
  const streamLabel = streamNames.length ? `Поток · ${compactNames(streamNames)}` : null
  const wideStream = Boolean(streamLabel && spansGroups)
  const cardClassName = `h-full overflow-hidden rounded-md border bg-white px-2.5 ${weekHalf ? 'py-0.5' : 'py-2'} shadow-sm transition-colors ${conflict ? 'border-[#e99696] bg-[#fff6f6]' : 'border-[#c9d8e6] hover:border-[#5793bd] hover:bg-[#f7fbff]'} ${linkedHighlight ? 'ring-2 ring-inset ring-[#3b82b6]' : ''} ${streamLabel ? 'flex w-full flex-col items-stretch text-center [justify-content:safe_center]' : ''}`
  const roomText = view !== 'rooms' ? (
    <span className="mt-1 block min-w-0 truncate text-xs text-[#475569]" title={event.roomName ?? undefined}>{roomLabel(event.roomName)}</span>
  ) : null
  const teacherText = view !== 'teachers' || event.teachers.length > 1 ? (
    <span
      className={`flex min-w-0 flex-wrap gap-x-1.5 text-[#475569] ${weekHalf ? 'text-[11px] leading-3' : 'text-xs leading-4'} ${streamLabel ? 'justify-center' : ''} ${wideStream && !weekHalf ? 'mt-1' : ''}`}
      title={teacherNames.join(', ')}
    >
      {event.teachers.length ? event.teachers.map(({ id, name }, index) => (
        <span key={id} className="max-w-full [overflow-wrap:anywhere]">
          {compactTeacherName(name)}{index < event.teachers.length - 1 ? ',' : ''}
        </span>
      )) : !weekHalf ? 'преподаватель не указан' : null}
    </span>
  ) : null
  const timeText = (
    <span className="mt-1 block text-[11px] font-semibold text-[#1769aa]">
      {event.startTime}–{event.endTime}
      {event.pairNumber == null ? null : ` · ${event.pairNumber} пара`}
    </span>
  )
  const content = weekHalf ? (
    <>
      <span className="block truncate text-sm font-semibold leading-4 text-[#0b2b50]" title={event.subjectName}>{event.subjectName || 'Без названия'}</span>
      <span className="block truncate text-[11px] leading-3 text-[#475569]" title={[streamLabel, event.roomName].filter(Boolean).join(' · ')}>
        {weekHalf === 1 ? 'Нечётные' : 'Чётные'} · {event.lessonType}
        {streamLabel ? ` · ${streamLabel}` : null}
        {view !== 'rooms' && event.roomName ? ` · ${roomLabel(event.roomName)}` : null}
        {conflict ? ' · Ресурс занят' : null}
      </span>
      {teacherText}
    </>
  ) : (
    <>
      <span className="line-clamp-2 text-sm font-semibold leading-4 text-[#0b2b50]">{event.subjectName || 'Без названия'}</span>
      <span className="mt-1 block truncate text-xs font-medium text-[#3b7fb3]" title={streamLabel ?? undefined}>
        {event.lessonType}{streamLabel ? ` · ${streamLabel}` : null}
      </span>
      {view !== 'audiences' ? (
        <span className="mt-1 block truncate text-xs text-[#475569]" title={audienceNames.join(', ')}>
          {audienceNames.length ? compactNames(audienceNames) : 'состав не указан'}
        </span>
      ) : null}
      {wideStream ? (
        <span className="flex w-full flex-wrap items-baseline justify-evenly gap-x-4">
          {roomText}
          {teacherText}
          {timeText}
        </span>
      ) : <>{roomText}{teacherText}</>}
      {event.isManualOverride ? <span className="mt-1 block text-[11px] font-semibold text-[#9a6700]">Изменено вручную</span> : null}
      {event.lockMask > 0 ? <span className="mt-1 block text-[11px] font-semibold text-[#475569]">Размещение закреплено</span> : null}
      {!wideStream ? timeText : null}
      {conflict ? <span className="mt-1 block text-[11px] font-semibold text-[#b42318]">Ресурс занят одновременно</span> : null}
    </>
  )

  if (presentation || !onOpenDetails) {
    return <div className={cardClassName}>{content}</div>
  }

  return (
    <button
      type="button"
      aria-haspopup="dialog"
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
      onClick={(clickEvent) => {
        if (suppressClickAfterDragRef.current) {
          suppressClickAfterDragRef.current = false
          return
        }
        clickEvent.currentTarget.focus({ preventScroll: true })
        onOpenDetails(event)
      }}
      className={`${cardClassName} ${streamLabel ? '' : 'flex w-full flex-col items-stretch text-left'} [&>span]:shrink-0 ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'} focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b82b6]`}
    >
      {content}
    </button>
  )
}

function ColumnHeader({ column }: { column: ScheduleBoardColumn }) {
  return (
    <th className="sticky top-0 z-20 h-[68px] w-[240px] min-w-[240px] border-b border-r border-[#cbd5e1] bg-[#fffdf5] px-3 py-2 align-middle">
      <div className={`truncate text-sm font-bold ${column.missing ? 'text-[#9a6700]' : 'text-[#0b2b50]'}`} title={column.name}>
        {column.name}
      </div>
      {column.warning
        ? <div className="mt-0.5 text-xs font-semibold text-[#9a6700]">{column.warning}</div>
        : column.subtitle ? <div className="mt-0.5 text-xs font-normal text-[#64748b]">{column.subtitle}</div> : null}
    </th>
  )
}

export default function ScheduleBoardGrid({
  audiences,
  studyGroups = [],
  events,
  unassignedItems,
  draggedUnassignedItem,
  timeSlots,
  view,
  presentation,
  showAlternatingWeeks = true,
  onOpenDetails,
  onPreviewMove,
  onMoveEvent,
  onPreviewPlaceSeries,
  onPlaceSeries
}: {
  audiences: ScheduleBoardAudience[]
  studyGroups?: ScheduleBoardStudyGroup[]
  events: ScheduleBoardEvent[]
  unassignedItems: ScheduleBoardUnassignedItem[]
  draggedUnassignedItem: ScheduleBoardUnassignedItem | null
  timeSlots: ScheduleBoardTimeSlot[]
  view: ScheduleBoardView
  presentation: boolean
  showAlternatingWeeks?: boolean
  onOpenDetails?: (event: ScheduleBoardEvent) => void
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
  const [hoveredFragment, setHoveredFragment] = useState<number | null>(null)
  const [focusedFragment, setFocusedFragment] = useState<number | null>(null)
  const previewCacheRef = useRef(new Map<string, ScheduleBoardMovePreview>())
  const previewTimerRef = useRef<number | null>(null)
  const previewRequestRef = useRef(0)
  const slots = timeSlots.length ? timeSlots : FALLBACK_TIMES
  const timeline = useMemo(
    () => buildScheduleBoardTimeline(slots, events),
    [events, slots]
  )
  const timelineHeight = Math.max(696, Math.round(timeline.durationMinutes * 1.08))
  const halfHourGridPercent = (30 / timeline.durationMinutes) * 100
  const columns = useMemo(
    () => buildScheduleBoardColumns(view, audiences, studyGroups, events, unassignedItems),
    [audiences, events, studyGroups, unassignedItems, view]
  )
  const activeDragged: ScheduleBoardDragSource | null = dragged
    ? { kind: 'event', event: dragged.event, key: dragged.key }
    : draggedUnassignedItem
      ? { kind: 'unassigned', item: draggedUnassignedItem, key: draggedUnassignedItem.key }
      : null
  const eventsByCell = useMemo(() => {
    const index = new Map<string, ScheduleBoardEvent[]>()
    for (const event of events) {
      for (const columnKey of eventColumnKeys(event, view)) {
        const key = cellKey(event.dayOfWeek, columnKey)
        const list = index.get(key) ?? []
        list.push(event)
        index.set(key, list)
      }
    }
    for (const list of index.values()) {
      list.sort((left, right) => left.startTime.localeCompare(right.startTime) || left.endTime.localeCompare(right.endTime) || left.scheduleId - right.scheduleId)
    }
    return index
  }, [events, view])
  const { eventSpanByStart, fragmentedStreamIds } = useMemo(() => {
    const spans = new Map<string, number>()
    const fragmentedStreamIds = new Set<number>()
    if (view === 'audiences') {
      for (const event of events) {
        const eventSpans = scheduleBoardEventSpans(event, view, columns)
        if (eventSpans.length > 1 && event.audiences.some((audience) => audience.audienceType === 'stream')) {
          fragmentedStreamIds.add(event.scheduleId)
        }
        for (const span of eventSpans) {
          spans.set(`${event.scheduleId}:${span.startColumnKey}`, span.columnCount)
        }
      }
    }
    return { eventSpanByStart: spans, fragmentedStreamIds }
  }, [columns, events, view])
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
        return source.item.reason || 'Сначала заполните обязательные данные занятия.'
      }
      if (view === 'rooms') {
        return column.missing ? 'Выберите колонку конкретной аудитории.' : null
      }
      if (view === 'audiences') {
        return column.audienceIds?.some((audienceId) => source.item.audienceIds.includes(audienceId))
          ? null
          : 'Перетащите занятие в колонку одной из его учебных групп.'
      }
      if (!source.item.teacherIds.length) {
        return 'Занятие без преподавателя не отображается в разрезе преподавателей. Разместите его в разрезе групп или аудиторий.'
      }
      return column.teacherId && source.item.teacherIds.includes(column.teacherId)
        ? null
        : 'Перетащите занятие в колонку одного из его преподавателей.'
    }

    const event = source.event
    if (
      target
      && event.dayOfWeek === target.dayOfWeek
      && event.startTime === target.startTime
      && event.endTime === target.endTime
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
      : 'В этом разрезе перенос не меняет состав слушателей. Перенесите карточку внутри колонки текущей учебной группы.'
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

  const resolveTargetAudience = (
    source: ScheduleBoardDragSource,
    target: ScheduleBoardDropTarget
  ): ScheduleBoardDropTarget => {
    if (view !== 'audiences') return target
    const sourceAudienceIds = source.kind === 'event'
      ? source.event.audiences.map((audience) => audience.id)
      : source.item.audienceIds
    const audienceId = target.column.audienceIds?.find((id) => sourceAudienceIds.includes(id))
      ?? target.column.audienceId
      ?? null
    return { ...target, column: { ...target.column, audienceId } }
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
        hasCapacityWarning: cached.hasCapacityWarning,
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
        const resolvedTarget = resolveTargetAudience(source, target)
        try {
          if (source.kind === 'event') {
            result = onPreviewMove
              ? await onPreviewMove(source.event, resolvedTarget)
              : { allowed: true, message: 'Можно перенести: конфликтов не найдено.', alternatives: [] }
          } else {
            result = onPreviewPlaceSeries
              ? await onPreviewPlaceSeries(source.item, resolvedTarget)
              : { allowed: false, message: 'Размещение занятия недоступно.', alternatives: [] }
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
          hasCapacityWarning: result.hasCapacityWarning,
          alternatives: result.alternatives
        })
      })()
    }, 250)
  }

  const handleDragOver = (
    dragEvent: DragEvent<HTMLElement>,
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

  const resolveDropTargetAtPointer = (
    dayOfWeek: number,
    column: ScheduleBoardColumn,
    cellKeyValue: string,
    clientY: number,
    cell: HTMLTableCellElement
  ): ResolvedScheduleBoardDropTarget | null => {
    const bounds = cell.getBoundingClientRect()
    if (bounds.height <= 0) return null
    const positionPercent = ((clientY - bounds.top) / bounds.height) * 100
    const slot = resolveScheduleBoardGuideAtPosition(slots, timeline, positionPercent)
    if (!slot) return null
    return {
      key: `${cellKeyValue}:guide:${slot.startTime}:${slot.endTime}`,
      target: {
        dayOfWeek,
        pairNumber: slot.pairNumber,
        startTime: slot.startTime,
        endTime: slot.endTime,
        column
      }
    }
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
    <div className="isolate min-h-0 flex-1 overflow-auto bg-[#eef3f7]">
      <table className="min-w-max border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th className="sticky left-0 top-0 z-30 h-[68px] w-[155px] min-w-[155px] border-b border-r border-[#cbd5e1] bg-[#fffdf5] px-3 text-xs font-semibold uppercase text-[#64748b] shadow-[2px_0_3px_rgba(15,23,42,0.06)]">
              День / время
            </th>
            {columns.map((column) => <ColumnHeader key={column.key} column={column} />)}
          </tr>
        </thead>
        {/* Keep cards and drop previews in the body layer, below the sticky headers.
            Share the layer across resource cells so group cards can span adjacent columns. */}
        <tbody className="relative z-0">
          {SCHEDULE_BOARD_DAY_NAMES.map((dayName, dayOfWeek) => (
            <tr key={dayOfWeek} data-board-day={dayOfWeek}>
              <th
                className="sticky left-0 z-30 w-[155px] min-w-[155px] border-b border-r border-[#cbd5e1] bg-[#fffdf8] p-0 align-top shadow-[2px_0_3px_rgba(15,23,42,0.06)]"
                style={{ height: `${timelineHeight}px` }}
              >
                <div className="absolute inset-0 overflow-hidden">
                  <div className="absolute left-2 top-2 z-10 rounded bg-[#fffdf8]/95 px-1.5 py-1 text-sm font-semibold text-[#0b2b50] shadow-sm">
                    {dayName}
                  </div>
                  {slots.map((slot) => {
                    const geometry = scheduleBoardTimeGeometry(slot, timeline)
                    if (!geometry) return null
                    return (
                      <div
                        key={`${slot.pairNumber}:${slot.startTime}:${slot.endTime}`}
                        className="absolute inset-x-0 border-y border-dashed border-[#9eb8cf] bg-[#eaf3fa]/25 text-xs text-[#64748b]"
                        style={{ top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%` }}
                      >
                        <span className="absolute left-2 top-0 -translate-y-1/2 bg-[#fffdf8] px-1">{slot.startTime}</span>
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 font-semibold text-[#334155]">{slot.pairNumber} пара</span>
                        <span className="absolute bottom-0 left-2 translate-y-1/2 bg-[#fffdf8] px-1">{slot.endTime}</span>
                      </div>
                    )
                  })}
                </div>
              </th>
              {columns.map((column) => {
                const key = cellKey(dayOfWeek, column.key)
                const cellEvents = eventsByCell.get(key) ?? []
                const spans = new Map<number, number>()
                for (const event of cellEvents) {
                  const span = view === 'audiences' ? eventSpanByStart.get(`${event.scheduleId}:${column.key}`) : 1
                  if (span) spans.set(event.scheduleId, span)
                }
                const displayed = cellEvents.filter((event) => spans.has(event.scheduleId))
                const displayEvents = showAlternatingWeeks
                  ? groupParityEvents(displayed, spans)
                  : displayed.map((event) => ({ event, alternate: null }))
                const conflictingScheduleIds = new Set<number>()
                if (!column.missing) {
                  for (let leftIndex = 0; leftIndex < cellEvents.length; leftIndex += 1) {
                    for (let rightIndex = leftIndex + 1; rightIndex < cellEvents.length; rightIndex += 1) {
                      const left = cellEvents[leftIndex]
                      const right = cellEvents[rightIndex]
                      if (!scheduleBoardIntervalsOverlap(left, right)) continue
                      if (left.scheduleRefs.length && right.scheduleRefs.length
                        && !left.scheduleRefs.some((ref) => right.scheduleRefs.some((other) => ref.lessonDate === other.lessonDate))) continue
                      conflictingScheduleIds.add(left.scheduleId)
                      conflictingScheduleIds.add(right.scheduleId)
                    }
                  }
                }
                const pairedIds = new Set(displayEvents.flatMap(({ alternate }) => alternate ? [alternate.scheduleId] : []))
                const laneLayout = buildScheduleBoardLaneLayout(cellEvents.filter((event) => !pairedIds.has(event.scheduleId)))
                const hasCellPreview = activeDropKey?.startsWith(`${key}:guide:`) === true && dropPreview?.key === activeDropKey
                return (
                  <td
                    key={column.key}
                    data-board-resource={column.key}
                    onDragEnter={(dragEvent) => {
                      if (!activeDragged) return
                      const resolved = resolveDropTargetAtPointer(dayOfWeek, column, key, dragEvent.clientY, dragEvent.currentTarget)
                      if (!resolved) return
                      dragEvent.preventDefault()
                      startPreview(activeDragged, column, resolved.key, resolved.target)
                    }}
                    onDragOver={(dragEvent) => {
                      if (!activeDragged) return
                      const resolved = resolveDropTargetAtPointer(dayOfWeek, column, key, dragEvent.clientY, dragEvent.currentTarget)
                      if (!resolved) return
                      if (activeDropKey !== resolved.key) {
                        startPreview(activeDragged, column, resolved.key, resolved.target)
                      }
                      handleDragOver(dragEvent, activeDragged, column, resolved.key, resolved.target)
                    }}
                    onDrop={(dropEvent) => {
                      if (!activeDragged) return
                      const resolved = resolveDropTargetAtPointer(dayOfWeek, column, key, dropEvent.clientY, dropEvent.currentTarget)
                      if (!resolved) return
                      dropEvent.preventDefault()
                      if (dropPreview?.key !== resolved.key || dropPreview.status !== 'allowed') return
                      clearPreview()
                      if (activeDragged.kind === 'event') {
                        void onMoveEvent?.(activeDragged.event, resolveTargetAudience(activeDragged, resolved.target))
                      } else {
                        void onPlaceSeries?.(activeDragged.item, resolveTargetAudience(activeDragged, resolved.target))
                      }
                    }}
                    className={`relative w-[240px] min-w-[240px] ${view === 'audiences' ? 'overflow-visible' : 'overflow-hidden'} border-b border-r border-[#d8e1e9] p-0 align-top ${conflictingScheduleIds.size ? 'bg-[#fff8f8]' : 'bg-white/80'}`}
                    style={{
                      height: `${timelineHeight}px`,
                      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent calc(${halfHourGridPercent}% - 1px), #edf1f5 ${halfHourGridPercent}%)`
                    }}
                  >
                    {slots.map((slot) => {
                      const geometry = scheduleBoardTimeGeometry(slot, timeline)
                      if (!geometry) return null
                      const dropKey = `${key}:guide:${slot.startTime}:${slot.endTime}`
                      const cellPreview = activeDropKey === dropKey && dropPreview?.key === dropKey ? dropPreview : null
                      const previewAlternatives = cellPreview ? visiblePreviewAlternatives(cellPreview.alternatives) : []
                      return (
                        <div
                          key={`${slot.pairNumber}:${slot.startTime}:${slot.endTime}`}
                          data-drop-start-time={slot.startTime}
                          data-drop-end-time={slot.endTime}
                          className={`pointer-events-none absolute inset-x-0 ${cellPreview ? 'z-20' : 'z-0'} border-y border-dashed border-[#9eb8cf]/70 transition-colors ${
                            cellPreview?.status === 'allowed' && !cellPreview.hasCapacityWarning
                              ? 'bg-[#eaf8ef] ring-2 ring-inset ring-[#2f855a]'
                              : cellPreview?.status === 'blocked'
                                ? 'bg-[#fff1f2] ring-2 ring-inset ring-[#dc2626]'
                                : cellPreview?.status === 'checking' || cellPreview?.hasCapacityWarning
                                  ? 'bg-[#fff8df] ring-2 ring-inset ring-[#d69e2e]'
                                  : 'bg-[#eaf3fa]/20'
                          }`}
                          style={{
                            top: `${geometry.topPercent}%`,
                            height: `${geometry.heightPercent}%`
                          }}
                        >
                          {cellPreview ? (
                            <div
                              role="status"
                              title={[
                                cellPreview.message,
                                ...cellPreview.alternatives.map((alternative) => `${alternative.kind === 'time' ? 'Время' : 'Аудитория'}: ${alternative.label}`)
                              ].join('\n')}
                              className={`pointer-events-none absolute inset-x-1.5 top-1.5 z-30 max-h-[108px] overflow-hidden rounded-md border px-2 py-1.5 text-[11px] font-semibold leading-4 shadow-sm ${
                                cellPreview.status === 'allowed' && !cellPreview.hasCapacityWarning
                                  ? 'border-[#86c89a] bg-[#f0fff4] text-[#166534]'
                                  : cellPreview.status === 'blocked'
                                    ? 'border-[#f0a4a4] bg-[#fff7f7] text-[#b42318]'
                                    : 'border-[#e7c76a] bg-[#fffdf0] text-[#8a5a00]'
                              }`}
                            >
                              <div className={previewAlternatives.length ? 'line-clamp-2' : 'line-clamp-3'}>{cellPreview.message}</div>
                              {previewAlternatives.length ? (
                                <div className="mt-1 border-t border-current/15 pt-1 font-medium text-[#0b2b50]">
                                  <div className="font-semibold text-[#475569]">Допустимые варианты:</div>
                                  {previewAlternatives.map((alternative) => (
                                    <div key={`${alternative.kind}:${alternative.label}`} className="truncate">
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
                        </div>
                      )
                    })}
                    {displayEvents.map((displayEvent) => {
                      const event = displayEvent.event
                      const alternate = displayEvent.alternate
                      const geometry = scheduleBoardTimeGeometry(event, timeline)
                      if (!geometry) return null
                      const audienceSpan = spans.get(event.scheduleId) ?? 1
                      const spansGroups = view === 'audiences' && audienceSpan > 1
                      const lane = laneLayout.get(event.scheduleId) ?? { lane: 0, laneCount: 1 }
                      return (
                        <div
                          key={`${event.scheduleId}-${event.seriesId}-${column.key}-${event.startTime}-${event.endTime}`}
                          data-schedule-event={event.scheduleId}
                          data-start-time={event.startTime}
                          data-end-time={event.endTime}
                          data-lane={lane.lane}
                          data-lane-count={lane.laneCount}
                          className={`absolute z-10 ${hasCellPreview ? 'opacity-35' : ''}`}
                          style={{
                            top: `${geometry.topPercent}%`,
                            height: `${geometry.heightPercent}%`,
                            left: spansGroups ? '6px' : `calc(${(lane.lane * 100) / lane.laneCount}% + 6px)`,
                            width: spansGroups
                              ? `calc(${audienceSpan * 100}% - 12px)`
                              : `calc(${100 / lane.laneCount}% - 12px)`
                          }}
                        >
                          {[event, alternate].map((item) => {
                            if (!item) return null
                            const half = showAlternatingWeeks ? alternatingWeek(item) : 0
                            const isStreamFragment = fragmentedStreamIds.has(item.scheduleId)
                            return (
                              <div
                                key={item.scheduleId}
                                data-week-half={half || undefined}
                                onMouseEnter={isStreamFragment ? () => setHoveredFragment(item.scheduleId) : undefined}
                                onMouseLeave={isStreamFragment ? () => setHoveredFragment(null) : undefined}
                                onFocus={isStreamFragment ? () => setFocusedFragment(item.scheduleId) : undefined}
                                onBlur={isStreamFragment ? () => setFocusedFragment(null) : undefined}
                                className={half === 1 ? 'absolute inset-x-0 top-0 h-1/2' : half === 2 ? 'absolute inset-x-0 bottom-0 h-1/2' : 'h-full'}
                              >
                                <ScheduleBoardEventCard
                                  event={item}
                                  conflict={conflictingScheduleIds.has(item.scheduleId)}
                                  presentation={presentation}
                                  view={view}
                                  dragKey={`${item.scheduleId}:${column.key}:${item.startTime}:${item.endTime}`}
                                  weekHalf={half}
                                  spansGroups={spansGroups}
                                  linkedHighlight={isStreamFragment && (hoveredFragment === item.scheduleId || focusedFragment === item.scheduleId)}
                                  onOpenDetails={onOpenDetails}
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
                              </div>
                            )
                          })}
                        </div>
                      )
                    })}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
