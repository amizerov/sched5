'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { History, RefreshCw, X } from 'lucide-react'
import { loadScheduleAuditHistory } from '@/app/schedule/audit/actions'
import type {
  ScheduleAuditEntityType,
  ScheduleAuditEvent,
  ScheduleAuditOperation
} from '@/lib/schedule-audit'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import { buildAuditDiff } from '@/lib/audit-diff'

const operationLabels: Record<ScheduleAuditOperation, string> = {
  CREATE: 'Создание',
  UPDATE: 'Изменение',
  DELETE: 'Удаление',
  ARCHIVE: 'Архивирование',
  SET_WORKING: 'Назначение рабочим'
}

function formatJson(value: string | null): string {
  if (!value) return '—'
  try {
    return JSON.stringify(JSON.parse(value), null, 2)
  } catch {
    return value
  }
}

function formatOccurredAt(value: string): string {
  return new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium'
  }).format(new Date(value))
}

function formatDiffValue(value: unknown): string {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Да' : 'Нет'
  if (typeof value === 'string') {
    const dateMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/)
    if (dateMatch) {
      const [, year, month, day, hour, minute, second] = dateMatch
      return hour
        ? `${day}.${month}.${year}, ${hour}:${minute}${second ? `:${second}` : ''}`
        : `${day}.${month}.${year}`
    }
    return value
  }
  if (typeof value === 'number') return String(value)
  return JSON.stringify(value, null, 2)
}

function entityLabel(event: ScheduleAuditEvent): string {
  const label = event.entityType === 'Timetable' ? 'Расписание' : 'Серия'
  return `${label} #${event.entityId}`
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
  const [events, setEvents] = useState<ScheduleAuditEvent[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 90, y: 55, width: 1320, height: 780 },
    minWidth: 780,
    minHeight: 480,
    storageKey: 'scheduleAuditDialog'
  })

  const load = useCallback(() => {
    setMessage('')
    startTransition(async () => {
      const result = await loadScheduleAuditHistory({
        timetableId: props.timetableId,
        entityType: props.entityType,
        entityId: props.entityId,
        limit: 100
      })
      if (!result.success) {
        setEvents([])
        setSelectedId(null)
        setMessage(result.message)
        return
      }
      setEvents(result.events)
      setSelectedId((current) => (
        current && result.events.some((event) => event.id === current)
          ? current
          : result.events[0]?.id ?? null
      ))
    })
  }, [props.entityId, props.entityType, props.timetableId])

  useEffect(() => {
    if (!props.open) return
    load()
  }, [load, props.open])

  useEffect(() => {
    if (!props.open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') props.onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [props.onClose, props.open])

  const selectedEvent = useMemo(
    () => events.find((event) => event.id === selectedId) ?? null,
    [events, selectedId]
  )
  const selectedDiff = useMemo(
    () => selectedEvent
      ? buildAuditDiff(selectedEvent.beforeJson, selectedEvent.afterJson)
      : [],
    [selectedEvent]
  )

  if (!props.open || typeof document === 'undefined') return null

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-[#0b2b50]/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-audit-title"
        className="absolute flex flex-col overflow-hidden rounded-lg border border-[#cbd5e1] bg-white shadow-2xl"
        style={windowStyle}
      >
        <header
          className="flex shrink-0 select-none items-center justify-between gap-4 border-b border-[#dbe4ee] bg-[#fffdf2] px-5 py-3"
          onMouseDown={handleHeaderMouseDown}
        >
          <div className="flex min-w-0 items-center gap-2">
            <History className="h-5 w-5 shrink-0 text-[#3b7fb3]" aria-hidden="true" />
            <div className="min-w-0">
              <h2 id="schedule-audit-title" className="truncate text-lg font-bold text-[#0b2b50]">
                {props.title ?? 'История изменений'}
              </h2>
              <p className="text-xs text-[#64748b]">Автор, время, причина и снимки данных до/после</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={load}
              disabled={isPending}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-white hover:text-[#0b2b50] disabled:opacity-50"
              aria-label="Обновить журнал"
              title="Обновить журнал"
            >
              <RefreshCw className={`h-4 w-4 ${isPending ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={props.onClose}
              className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748b] hover:bg-white hover:text-[#0b2b50]"
              aria-label="Закрыть журнал"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-[330px_minmax(0,1fr)]">
          <aside className="min-h-0 overflow-y-auto border-r border-[#dbe4ee] bg-[#f8fafc] p-3">
            {message ? (
              <div className="rounded-md border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#991b1b]">{message}</div>
            ) : isPending && events.length === 0 ? (
              <div className="p-4 text-sm text-[#64748b]">Загрузка истории…</div>
            ) : events.length === 0 ? (
              <div className="p-4 text-sm text-[#64748b]">Для выбранного объекта записей пока нет.</div>
            ) : (
              <div className="space-y-2">
                {events.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => setSelectedId(event.id)}
                    className={`w-full rounded-md border p-3 text-left transition-colors ${
                      selectedId === event.id
                        ? 'border-[#3b82b6] bg-[#eaf3fb]'
                        : 'border-[#dbe4ee] bg-white hover:bg-[#f1f5f9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-sm text-[#0b2b50]">{operationLabels[event.operation]}</strong>
                      <span className="text-[11px] text-[#64748b]">#{event.id}</span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#3b7fb3]">{entityLabel(event)}</div>
                    <div className="mt-1 text-xs text-[#475569]">{formatOccurredAt(event.occurredAt)}</div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#334155]">{event.actorLogin}</div>
                    <div className="mt-1 line-clamp-2 text-xs text-[#64748b]">{event.reason}</div>
                  </button>
                ))}
              </div>
            )}
          </aside>

          <main className="min-h-0 overflow-y-auto p-5">
            {selectedEvent ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#dbe4ee] bg-[#f8fafc] p-4 text-sm md:grid-cols-5">
                  <div><span className="block text-xs text-[#64748b]">Автор</span><strong>{selectedEvent.actorLogin}</strong></div>
                  <div><span className="block text-xs text-[#64748b]">Роль</span><strong>{selectedEvent.actorRoleCode ?? '—'}</strong></div>
                  <div><span className="block text-xs text-[#64748b]">Время</span><strong>{formatOccurredAt(selectedEvent.occurredAt)}</strong></div>
                  <div><span className="block text-xs text-[#64748b]">Операция</span><strong>{operationLabels[selectedEvent.operation]}</strong></div>
                  <div><span className="block text-xs text-[#64748b]">Объект</span><strong>{entityLabel(selectedEvent)}</strong></div>
                  <div className="col-span-2 md:col-span-5">
                    <span className="block text-xs text-[#64748b]">Причина</span>
                    <strong>{selectedEvent.reason}</strong>
                  </div>
                </div>
                {selectedEvent.beforeJson && selectedEvent.afterJson ? (
                  <section className="overflow-hidden rounded-lg border border-[#dbe4ee] bg-white">
                    <div className="flex items-center justify-between gap-3 border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-3">
                      <h3 className="text-sm font-bold text-[#0b2b50]">Изменённые поля</h3>
                      <span className="rounded-full bg-[#eaf3fb] px-2.5 py-1 text-xs font-semibold text-[#2f6f9f]">
                        {selectedDiff.length}
                      </span>
                    </div>
                    {selectedDiff.length ? (
                      <div className="max-h-[440px] overflow-auto">
                        <table className="w-full table-fixed border-collapse text-sm">
                          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase text-[#64748b]">
                            <tr>
                              <th className="w-[34%] border-b border-[#dbe4ee] px-4 py-2">Поле</th>
                              <th className="w-[33%] border-b border-[#dbe4ee] px-4 py-2">Было</th>
                              <th className="w-[33%] border-b border-[#dbe4ee] px-4 py-2">Стало</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedDiff.map((entry, index) => (
                              <tr key={`${entry.path}-${index}`} className="align-top even:bg-[#f8fafc]">
                                <td className="border-b border-[#e7edf3] px-4 py-3 font-semibold text-[#0b2b50]">{entry.path || 'Значение'}</td>
                                <td className="border-b border-[#e7edf3] px-4 py-3">
                                  <pre className="whitespace-pre-wrap break-words font-sans text-sm text-[#7f1d1d]">{formatDiffValue(entry.before)}</pre>
                                </td>
                                <td className="border-b border-[#e7edf3] px-4 py-3">
                                  <pre className="whitespace-pre-wrap break-words font-sans text-sm text-[#166534]">{formatDiffValue(entry.after)}</pre>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-5 text-sm text-[#64748b]">
                        Предметных изменений не найдено. Изменились только служебные поля версии или времени обновления.
                      </div>
                    )}
                    <details className="border-t border-[#dbe4ee]">
                      <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0b2b50]">
                        Полные технические снимки
                      </summary>
                      <div className="grid min-h-[320px] grid-cols-1 gap-4 border-t border-[#dbe4ee] p-4 xl:grid-cols-2">
                        <section className="min-w-0 rounded-lg border border-[#dbe4ee] bg-white">
                          <h3 className="border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-2 text-sm font-bold text-[#0b2b50]">До изменения (before)</h3>
                          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-[#334155]">{formatJson(selectedEvent.beforeJson)}</pre>
                        </section>
                        <section className="min-w-0 rounded-lg border border-[#dbe4ee] bg-white">
                          <h3 className="border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-2 text-sm font-bold text-[#0b2b50]">После изменения (after)</h3>
                          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-[#334155]">{formatJson(selectedEvent.afterJson)}</pre>
                        </section>
                      </div>
                    </details>
                  </section>
                ) : (
                  <section className="min-w-0 rounded-lg border border-[#dbe4ee] bg-white">
                    <h3 className="border-b border-[#dbe4ee] bg-[#f8fafc] px-4 py-2 text-sm font-bold text-[#0b2b50]">
                      {selectedEvent.afterJson ? 'Созданное состояние' : 'Состояние перед удалением'}
                    </h3>
                    <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap break-words p-4 text-xs leading-5 text-[#334155]">
                      {formatJson(selectedEvent.afterJson ?? selectedEvent.beforeJson)}
                    </pre>
                  </section>
                )}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#64748b]">
                Выберите запись слева.
              </div>
            )}
          </main>
        </div>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>,
    document.body
  )
}
