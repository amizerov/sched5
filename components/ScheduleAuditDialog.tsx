'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import {
  CalendarDays,
  ChevronDown,
  Code2,
  Download,
  Filter,
  History,
  Maximize2,
  Minimize2,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
  UsersRound,
  X
} from 'lucide-react'
import {
  loadScheduleAuditHistory,
  type ScheduleAuditHistoryItem
} from '@/app/schedule/audit/actions'
import type {
  ScheduleAuditCursor,
  ScheduleAuditEntityType
} from '@/lib/schedule-audit'
import {
  visibleLessonChanges,
  type AuditPresentation,
  type LessonChange,
  type RelationChange
} from '@/lib/audit-presentation'

type OperationFilter = 'ALL' | 'CREATE' | 'UPDATE' | 'DELETE'

const PAGE_SIZE = 30
const LESSON_PAGE_SIZE = 10

const filterLabels: Record<OperationFilter, string> = {
  ALL: 'Все',
  CREATE: 'Создание',
  UPDATE: 'Изменение',
  DELETE: 'Удаление'
}

const operationStyles = {
  CREATE: {
    icon: Plus,
    iconClass: 'bg-[#eaf8ed] text-[#16a34a]',
    badgeClass: 'bg-[#eaf8ed] text-[#15803d]'
  },
  UPDATE: {
    icon: Pencil,
    iconClass: 'bg-[#e7f1ff] text-[#1683e8]',
    badgeClass: 'bg-[#e7f1ff] text-[#126bb8]'
  },
  DELETE: {
    icon: Minus,
    iconClass: 'bg-[#feebeb] text-[#dc2626]',
    badgeClass: 'bg-[#feebeb] text-[#b91c1c]'
  }
} as const

function operationStyle(operation: ScheduleAuditHistoryItem['operation']) {
  if (operation === 'CREATE') return operationStyles.CREATE
  if (operation === 'DELETE') return operationStyles.DELETE
  return operationStyles.UPDATE
}

function formatShortDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value))
}

function formatJson(value: string | null): string {
  if (!value) return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function lessonBadgeClass(kind: LessonChange['kind']): string {
  if (kind === 'added') return 'bg-[#eaf8ed] text-[#15803d]'
  if (kind === 'removed') return 'bg-[#feebeb] text-[#b91c1c]'
  if (kind === 'cancelled') return 'bg-[#fff1f1] text-[#b91c1c]'
  if (kind === 'restored') return 'bg-[#eaf8ed] text-[#15803d]'
  if (kind === 'room' || kind === 'moved' || kind === 'time') return 'bg-[#e7f1ff] text-[#126bb8]'
  return 'bg-[#fff5df] text-[#a15c00]'
}

function relationMark(change: RelationChange) {
  return change.kind === 'added'
    ? { symbol: '+', className: 'text-[#16a34a]' }
    : change.kind === 'removed'
      ? { symbol: '−', className: 'text-[#dc2626]' }
      : { symbol: '•', className: 'text-[#d97706]' }
}

function escapeReport(value: string): string {
  return value.replace(/\r?\n/g, ' ')
}

function buildReport(item: ScheduleAuditHistoryItem): string {
  const presentation = item.presentation
  const lines = [
    presentation.title,
    presentation.subtitle,
    `Причина: ${presentation.reason}`,
    presentation.summary.text ? `Сводка: ${presentation.summary.text}` : ''
  ].filter(Boolean)

  if (presentation.objectCard.length) {
    lines.push('', 'Карточка объекта')
    for (const field of presentation.objectCard) {
      lines.push(`${field.label}: ${escapeReport(field.value)}`)
    }
  }
  if (presentation.mainFields.length) {
    lines.push('', 'Основные параметры', 'Поле\tБыло\tСтало')
    for (const field of presentation.mainFields) {
      lines.push(`${field.label}\t${escapeReport(field.before)}\t${escapeReport(field.after)}`)
    }
  }
  const relations = [
    ['Преподаватели', presentation.teachers],
    ['Составы слушателей', presentation.audiences],
    ['Слоты шаблона', presentation.templateSlots]
  ] as const
  for (const [title, changes] of relations) {
    if (!changes.length) continue
    lines.push('', title)
    for (const change of changes) lines.push(change.text)
  }
  if (presentation.lessons.length) {
    lines.push('', 'Занятия', 'Дата\tПара/время\tИзменение\tБыло\tСтало')
    for (const lesson of presentation.lessons) {
      lines.push([
        lesson.date,
        lesson.time,
        lesson.change,
        escapeReport(lesson.before),
        escapeReport(lesson.after)
      ].join('\t'))
    }
  }
  return lines.join('\r\n')
}

function SummaryCard(props: {
  icon: typeof Plus
  iconClass: string
  label: string
  value: string
}) {
  const Icon = props.icon
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-lg border border-[#dbe4ee] bg-white px-4 py-3 shadow-sm">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${props.iconClass}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-[#64748b]">{props.label}</span>
        <strong className="block truncate text-sm text-[#0b2b50]">{props.value}</strong>
      </span>
    </div>
  )
}

function Section(props: {
  title: string
  icon: typeof CalendarDays
  summary?: string
  children: ReactNode
}) {
  const Icon = props.icon
  return (
    <details open className="group overflow-hidden rounded-lg border border-[#dbe4ee] bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-2 border-b border-[#e7edf3] px-4 py-3 text-sm font-bold text-[#0b2b50]">
        <Icon className="h-4 w-4 text-[#1683e8]" aria-hidden="true" />
        <span>{props.title}</span>
        {props.summary ? <span className="font-normal text-[#64748b]">{props.summary}</span> : null}
        <ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      {props.children}
    </details>
  )
}

function RelationList({ changes }: { changes: RelationChange[] }) {
  return (
    <div className="space-y-3 p-4">
      {changes.map((change) => {
        const mark = relationMark(change)
        return (
          <div key={`${change.kind}:${change.id}`} className="flex gap-2 text-sm leading-5 text-[#334155]">
            <span className={`font-bold ${mark.className}`}>{mark.symbol}</span>
            <span>{change.text}</span>
          </div>
        )
      })}
    </div>
  )
}

function ObjectCard({ presentation }: { presentation: AuditPresentation }) {
  return (
    <section className="rounded-lg border border-[#dbe4ee] bg-white p-4">
      <h3 className="mb-3 text-sm font-bold text-[#0b2b50]">
        {presentation.operation === 'DELETE' ? 'Удалённый объект' : 'Созданный объект'}
      </h3>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
        {presentation.objectCard.map((field) => (
          <div key={field.key} className="min-w-0">
            <dt className="text-xs font-semibold text-[#64748b]">{field.label}</dt>
            <dd className="mt-0.5 break-words text-sm font-semibold text-[#0b2b50]">{field.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function LessonTable(props: {
  presentation: AuditPresentation
  visibleCount: number
  onShowMore: () => void
}) {
  const visible = visibleLessonChanges(props.presentation.lessons, props.visibleCount)
  return (
    <Section
      title={props.presentation.operation === 'CREATE' ? 'Созданные занятия' : 'Занятия'}
      icon={CalendarDays}
      summary={props.presentation.summary.text}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs text-[#64748b]">
            <tr>
              <th className="border-b border-[#dbe4ee] px-3 py-2">Дата</th>
              <th className="border-b border-[#dbe4ee] px-3 py-2">Пара/время</th>
              <th className="border-b border-[#dbe4ee] px-3 py-2">Изменение</th>
              <th className="border-b border-[#dbe4ee] px-3 py-2">Было</th>
              <th className="border-b border-[#dbe4ee] px-3 py-2">Стало</th>
            </tr>
          </thead>
          <tbody>
            {visible.items.map((lesson) => (
              <tr key={lesson.id} className="align-top even:bg-[#fbfdff]">
                <td className="border-b border-[#e7edf3] px-3 py-2 whitespace-nowrap">{lesson.date}</td>
                <td className="border-b border-[#e7edf3] px-3 py-2 whitespace-nowrap">{lesson.time}</td>
                <td className="border-b border-[#e7edf3] px-3 py-2">
                  <span className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${lessonBadgeClass(lesson.kind)}`}>
                    {lesson.change}
                  </span>
                </td>
                <td className="max-w-[260px] border-b border-[#e7edf3] px-3 py-2 break-words text-[#7f1d1d]">{lesson.before}</td>
                <td className="max-w-[260px] border-b border-[#e7edf3] px-3 py-2 break-words text-[#166534]">{lesson.after}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {visible.remaining > 0 ? (
        <div className="border-t border-[#e7edf3] p-3 text-center">
          <button
            type="button"
            onClick={props.onShowMore}
            className="text-sm font-semibold text-[#1683e8] hover:text-[#0b2b50]"
          >
            Показать ещё {Math.min(LESSON_PAGE_SIZE, visible.remaining)} занятий
            <ChevronDown className="ml-1 inline h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </Section>
  )
}

function TechnicalDataDialog(props: {
  item: ScheduleAuditHistoryItem
  onClose: () => void
}) {
  return createPortal(
    <div className="fixed inset-0 z-[1020] flex items-center justify-center bg-[#0b2b50]/55 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Технические данные события"
        className="flex h-[min(720px,calc(100vh-32px))] w-[min(1100px,calc(100vw-32px))] flex-col overflow-hidden rounded-xl border border-[#cbd5e1] bg-white shadow-2xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#dbe4ee] bg-[#fffdf2] px-5 py-3">
          <div>
            <h2 className="font-bold text-[#0b2b50]">Технические данные</h2>
            <p className="text-xs text-[#64748b]">{props.item.presentation.title}</p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-white hover:text-[#0b2b50]"
            aria-label="Закрыть технические данные"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-4 min-[850px]:grid-cols-2 min-[850px]:overflow-hidden">
          <section className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-lg border border-[#dbe4ee]">
            <h3 className="shrink-0 border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-2 text-sm font-bold text-[#0b2b50]">До изменения (before)</h3>
            <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-[#334155]">{formatJson(props.item.beforeJson)}</pre>
          </section>
          <section className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-lg border border-[#dbe4ee]">
            <h3 className="shrink-0 border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-2 text-sm font-bold text-[#0b2b50]">После изменения (after)</h3>
            <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-[#334155]">{formatJson(props.item.afterJson)}</pre>
          </section>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function ScheduleAuditDialog(props: {
  open: boolean
  onClose: () => void
  timetableId: number
  entityType?: ScheduleAuditEntityType
  entityId?: number | null
  title?: string
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const [events, setEvents] = useState<ScheduleAuditHistoryItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [operationFilter, setOperationFilter] = useState<OperationFilter>('ALL')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState('')
  const [cursor, setCursor] = useState<ScheduleAuditCursor | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [canViewTechnicalData, setCanViewTechnicalData] = useState(false)
  const [technicalItem, setTechnicalItem] = useState<ScheduleAuditHistoryItem | null>(null)
  const [visibleLessonCount, setVisibleLessonCount] = useState(LESSON_PAGE_SIZE)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const load = useCallback((append = false) => {
    setMessage('')
    startTransition(async () => {
      const result = await loadScheduleAuditHistory({
        timetableId: props.timetableId,
        entityType: props.entityType,
        entityId: props.entityId,
        operation: operationFilter === 'ALL' ? null : operationFilter,
        cursor: append ? cursor : null,
        limit: PAGE_SIZE
      })
      if (!result.success) {
        if (!append) {
          setEvents([])
          setSelectedId(null)
        }
        setMessage(result.message)
        return
      }
      setCanViewTechnicalData(result.canViewTechnicalData)
      setHasMore(result.hasMore)
      setCursor(result.nextCursor)
      setEvents((current) => append ? [...current, ...result.events] : result.events)
      setSelectedId((current) => {
        const available = append ? [...events, ...result.events] : result.events
        return current && available.some((event) => event.id === current)
          ? current
          : available[0]?.id ?? null
      })
    })
  }, [
    cursor,
    events,
    operationFilter,
    props.entityId,
    props.entityType,
    props.timetableId
  ])

  useEffect(() => {
    if (!props.open) return
    setCursor(null)
    setEvents([])
    load(false)
    // Loading is intentionally restarted only when the dialog context or filter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operationFilter, props.entityId, props.entityType, props.open, props.timetableId])

  useEffect(() => {
    if (!props.open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (technicalItem) setTechnicalItem(null)
      else props.onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [props.onClose, props.open, technicalItem])

  useEffect(() => {
    setVisibleLessonCount(LESSON_PAGE_SIZE)
  }, [selectedId])

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedId) ?? null,
    [events, selectedId]
  )

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('ru-RU')
    if (!query) return events
    return events.filter((event) => [
      event.presentation.title,
      event.presentation.summary.text,
      event.actorLogin,
      event.reason
    ].some((value) => value.toLocaleLowerCase('ru-RU').includes(query)))
  }, [events, search])

  const downloadReport = () => {
    if (!selectedEvent) return
    const blob = new Blob([`\uFEFF${buildReport(selectedEvent)}`], {
      type: 'text/plain;charset=utf-8'
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `history-${selectedEvent.entityType.toLowerCase()}-${selectedEvent.entityId ?? selectedEvent.id}.txt`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  if (!props.open || typeof document === 'undefined') return null

  const presentation = selectedEvent?.presentation ?? null

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#0b2b50]/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-audit-title"
        className={`flex flex-col overflow-hidden border border-[#cbd5e1] bg-[#f8fafc] shadow-2xl ${
          isFullscreen ? 'fixed inset-2 rounded-lg' : 'rounded-xl'
        }`}
        style={isFullscreen ? undefined : {
          width: 'min(1180px, calc(100vw - 32px))',
          height: 'min(820px, calc(100vh - 32px))'
        }}
      >
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[#dbe4ee] bg-white px-5 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eef6ff] text-[#1683e8]">
              <History className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="schedule-audit-title" className="truncate text-lg font-bold text-[#0b2b50]">
                {props.title ?? 'История изменений'}
              </h2>
              <p className="text-xs text-[#64748b]">Просмотр изменений расписания</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => load(false)}
              disabled={isPending}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0b2b50] disabled:opacity-50"
              aria-label="Обновить журнал"
              title="Обновить журнал"
            >
              <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen((current) => !current)}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0b2b50]"
              aria-label={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
              title={isFullscreen ? 'Выйти из полноэкранного режима' : 'На весь экран'}
            >
              {isFullscreen
                ? <Minimize2 className="h-4 w-4" aria-hidden="true" />
                : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={props.onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#0b2b50]"
              aria-label="Закрыть журнал"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(190px,38%)_minmax(0,1fr)] min-[900px]:grid-cols-[330px_minmax(0,1fr)] min-[900px]:grid-rows-1">
          <aside className="flex min-h-0 flex-col border-b border-[#dbe4ee] bg-white min-[900px]:border-b-0 min-[900px]:border-r">
            <div className="shrink-0 space-y-3 border-b border-[#e7edf3] p-3">
              <div className="grid grid-cols-4 overflow-hidden rounded-md border border-[#dbe4ee]">
                {(Object.keys(filterLabels) as OperationFilter[]).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setOperationFilter(filter)}
                    className={`border-r border-[#e7edf3] px-2 py-2 text-xs font-semibold last:border-r-0 ${
                      operationFilter === filter
                        ? 'bg-[#1683e8] text-white'
                        : 'bg-white text-[#334155] hover:bg-[#f1f5f9]'
                    }`}
                  >
                    {filterLabels[filter]}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 rounded-md border border-[#dbe4ee] bg-white px-3 py-2">
                <Search className="h-4 w-4 shrink-0 text-[#94a3b8]" aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-[#94a3b8]"
                  placeholder="Автор, занятие, причина…"
                  aria-label="Поиск по загруженной истории"
                />
                <Filter className="h-4 w-4 text-[#94a3b8]" aria-hidden="true" />
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {message ? (
                <div className="rounded-md border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#991b1b]">{message}</div>
              ) : isPending && events.length === 0 ? (
                <div className="p-4 text-sm text-[#64748b]">Загрузка истории…</div>
              ) : filteredEvents.length === 0 ? (
                <div className="p-4 text-sm text-[#64748b]">
                  {events.length ? 'По вашему запросу ничего не найдено.' : 'Записей пока нет.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredEvents.map((event) => {
                    const style = operationStyle(event.operation)
                    const Icon = style.icon
                    return (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => setSelectedId(event.id)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${
                          selectedId === event.id
                            ? 'border-[#8ec5f4] bg-[#eef6ff] shadow-sm'
                            : 'border-[#dbe4ee] bg-white hover:bg-[#f8fafc]'
                        }`}
                      >
                        <div className="flex gap-3">
                          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${style.iconClass}`}>
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <strong className="block break-words text-sm text-[#0b2b50]">{event.presentation.title}</strong>
                            <span className="mt-1 block text-xs text-[#64748b]">
                              {formatShortDate(event.occurredAt)} <span className="px-1">·</span> {event.actorLogin}
                            </span>
                            <span className="mt-1.5 block line-clamp-2 text-xs leading-5 text-[#64748b]">
                              {event.presentation.summary.text}
                            </span>
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-[#e7edf3] p-3">
              {hasMore ? (
                <button
                  type="button"
                  onClick={() => load(true)}
                  disabled={isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-md border border-[#c9d9e8] bg-white px-3 py-2 text-sm font-semibold text-[#1683e8] hover:bg-[#f1f7fd] disabled:opacity-50"
                >
                  {isPending ? 'Загрузка…' : 'Загрузить ещё'}
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <p className="text-center text-xs text-[#94a3b8]">Показано записей: {events.length}</p>
              )}
            </div>
          </aside>

          <main className="min-h-0 overflow-y-auto">
            {selectedEvent && presentation ? (
              <div className="space-y-5 p-4 sm:p-5">
                <section className="sticky -top-4 z-20 -mx-4 border-b border-[#e7edf3] bg-[#f8fafc]/95 px-4 pb-4 pt-1 backdrop-blur sm:-top-5 sm:-mx-5 sm:px-5">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${operationStyle(selectedEvent.operation).iconClass}`}>
                      {(() => {
                        const Icon = operationStyle(selectedEvent.operation).icon
                        return <Icon className="h-5 w-5" aria-hidden="true" />
                      })()}
                    </span>
                    <div className="min-w-[240px] flex-1">
                      <h3 className="text-lg font-bold text-[#0b2b50]">{presentation.title}</h3>
                      <p className="mt-1 break-words text-sm text-[#64748b]">{presentation.subtitle}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canViewTechnicalData ? (
                        <button
                          type="button"
                          onClick={() => setTechnicalItem(selectedEvent)}
                          className="inline-flex items-center gap-2 rounded-md border border-[#dbe4ee] bg-white px-3 py-2 text-xs font-semibold text-[#64748b] hover:text-[#0b2b50]"
                        >
                          <Code2 className="h-4 w-4" aria-hidden="true" />
                          Технические данные
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={downloadReport}
                        className="inline-flex items-center gap-2 rounded-md border border-[#c9d9e8] bg-white px-3 py-2 text-xs font-semibold text-[#1683e8] hover:bg-[#f1f7fd]"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Скачать отчёт
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 break-words text-sm text-[#334155]">
                    <span className="mr-2 font-semibold text-[#64748b]">Причина:</span>
                    {presentation.reason}
                  </p>
                </section>

                <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
                  <SummaryCard icon={Plus} iconClass="bg-[#eaf8ed] text-[#16a34a]" label="Добавлено" value={`${presentation.summary.addedLessons} занятий`} />
                  <SummaryCard icon={Minus} iconClass="bg-[#feebeb] text-[#dc2626]" label="Удалено" value={`${presentation.summary.removedLessons} занятий`} />
                  <SummaryCard icon={Pencil} iconClass="bg-[#fff2e3] text-[#ea7b16]" label="Изменено" value={`${presentation.summary.changedLessons} занятий`} />
                  <SummaryCard icon={UsersRound} iconClass="bg-[#f4eaff] text-[#8b3fd1]" label="Составы" value={`${presentation.audiences.length} изменений`} />
                  <SummaryCard icon={CalendarDays} iconClass="bg-[#e7f1ff] text-[#1683e8]" label="Слоты шаблона" value={`${presentation.templateSlots.length} изменений`} />
                </section>

                {presentation.objectCard.length ? <ObjectCard presentation={presentation} /> : null}

                <div className="grid items-start gap-4 min-[1050px]:grid-cols-[minmax(0,1fr)_300px]">
                  <div className="space-y-4">
                    {presentation.mainFields.length ? (
                      <Section title="Основные параметры" icon={SlidersHorizontal}>
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[560px] border-collapse text-sm">
                            <thead className="bg-[#f8fafc] text-left text-xs text-[#64748b]">
                              <tr>
                                <th className="border-b border-[#dbe4ee] px-3 py-2">Поле</th>
                                <th className="border-b border-[#dbe4ee] px-3 py-2">Было</th>
                                <th className="border-b border-[#dbe4ee] px-3 py-2">Стало</th>
                              </tr>
                            </thead>
                            <tbody>
                              {presentation.mainFields.map((field) => (
                                <tr key={field.key} className="align-top even:bg-[#fbfdff]">
                                  <td className="border-b border-[#e7edf3] px-3 py-2 font-semibold text-[#334155]">{field.label}</td>
                                  <td className="border-b border-[#e7edf3] px-3 py-2 break-words text-[#7f1d1d]">{field.before}</td>
                                  <td className="border-b border-[#e7edf3] px-3 py-2 break-words text-[#166534]">{field.after}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </Section>
                    ) : null}

                  </div>

                  <div className="space-y-4">
                    {presentation.teachers.length ? (
                      <Section title="Преподаватели" icon={UserRound}>
                        <RelationList changes={presentation.teachers} />
                      </Section>
                    ) : null}
                    {presentation.audiences.length ? (
                      <Section title="Составы слушателей" icon={UsersRound}>
                        <RelationList changes={presentation.audiences} />
                      </Section>
                    ) : null}
                  </div>
                </div>

                {presentation.templateSlots.length ? (
                  <Section title="Слоты шаблона" icon={CalendarDays}>
                    <div className="grid gap-x-6 gap-y-2 p-4 lg:grid-cols-2">
                      {presentation.templateSlots.map((slot) => (
                        <p key={`${slot.kind}:${slot.id}`} className="text-sm leading-5 text-[#334155]">{slot.text}</p>
                      ))}
                    </div>
                  </Section>
                ) : null}

                {presentation.lessons.length ? (
                  <LessonTable
                    presentation={presentation}
                    visibleCount={visibleLessonCount}
                    onShowMore={() => setVisibleLessonCount((current) => current + LESSON_PAGE_SIZE)}
                  />
                ) : null}

                {!presentation.objectCard.length
                  && !presentation.mainFields.length
                  && !presentation.teachers.length
                  && !presentation.audiences.length
                  && !presentation.templateSlots.length
                  && !presentation.lessons.length ? (
                    <div className="rounded-lg border border-[#dbe4ee] bg-white p-8 text-center text-sm text-[#64748b]">
                      Пользовательских изменений не найдено. Изменились только служебные поля.
                    </div>
                  ) : null}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center p-6 text-sm text-[#64748b]">
                Выберите запись в журнале.
              </div>
            )}
          </main>
        </div>

        <footer className="flex shrink-0 justify-end border-t border-[#dbe4ee] bg-white px-5 py-3">
          <button
            type="button"
            onClick={props.onClose}
            className="rounded-md border border-[#dbe4ee] bg-white px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-[#f1f5f9]"
          >
            Закрыть
          </button>
        </footer>
      </div>
      {technicalItem ? (
        <TechnicalDataDialog item={technicalItem} onClose={() => setTechnicalItem(null)} />
      ) : null}
    </div>,
    document.body
  )
}
