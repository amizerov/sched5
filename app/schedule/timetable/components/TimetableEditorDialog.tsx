'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import TimetableEditorClient from '../[id]/TimetableEditor'
import { getTimetableById, type TimetableDetails } from '../actions'
import Alert from '@/components/Alert'
import ScheduleAuditDialog from '@/components/ScheduleAuditDialog'
import {
  ResizeHandles,
  oneCHeaderClassName,
  oneCWindowClassName,
  useWindowChrome
} from '@/components/modals/windowChrome'

const DEFAULT_WIDTH = 1180
const DEFAULT_HEIGHT = 820
const MIN_WIDTH = 760
const MIN_HEIGHT = 540

type TimetableEditorDialogProps = {
  open: boolean
  timetableId: number | null
  onClose: () => void
  onSaved: () => void
  onDeleted: () => void
  onMakeWorking: (timetable: TimetableDetails) => Promise<{ success: boolean; message: string }>
}

export default function TimetableEditorDialog({
  open,
  timetableId,
  onClose,
  onSaved,
  onDeleted,
  onMakeWorking
}: TimetableEditorDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const [timetable, setTimetable] = useState<TimetableDetails | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isAuditOpen, setIsAuditOpen] = useState(false)
  const [isWorkingAlertOpen, setIsWorkingAlertOpen] = useState(false)
  const [isMakingWorking, setIsMakingWorking] = useState(false)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: { x: 80, y: 32, width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT },
    minWidth: MIN_WIDTH,
    minHeight: MIN_HEIGHT,
    storageKey: 'timetableEditorDialog'
  })

  const loadTimetable = useCallback(async () => {
    const normalizedId = Number(timetableId)
    if (!open || !Number.isFinite(normalizedId) || normalizedId <= 0) return

    setIsLoading(true)
    setError('')
    setTimetable(null)
    try {
      const loaded = await getTimetableById(normalizedId)
      if (!loaded) {
        setError('Расписание не найдено или недоступно.')
        return
      }
      setTimetable(loaded)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить расписание.')
    } finally {
      setIsLoading(false)
    }
  }, [open, timetableId])

  useEffect(() => {
    if (!open) {
      setTimetable(null)
      setError('')
      setIsAuditOpen(false)
      setIsWorkingAlertOpen(false)
      setIsMakingWorking(false)
      return
    }
    void loadTimetable()
  }, [loadTimetable, open])

  useEffect(() => {
    if (!open) return
    openerRef.current = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.setTimeout(() => dialogRef.current?.focus(), 0)

    return () => {
      document.body.style.overflow = previousOverflow
      openerRef.current?.focus()
    }
  }, [open])

  const confirmMakeWorking = async () => {
    if (!timetable) return
    setIsMakingWorking(true)
    try {
      const result = await onMakeWorking(timetable)
      if (!result.success) return
      setIsWorkingAlertOpen(false)
      onClose()
    } finally {
      setIsMakingWorking(false)
    }
  }

  if (!open || !timetableId) return null

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/30"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="timetable-editor-dialog-title"
        tabIndex={-1}
        className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden outline-none`}
        style={windowStyle}
      >
        <header
          className={`${oneCHeaderClassName} flex shrink-0 items-start justify-between gap-4`}
          onMouseDown={handleHeaderMouseDown}
        >
          <div className="min-w-0">
            <h2 id="timetable-editor-dialog-title" className="truncate text-lg font-bold text-[#0b2b50]">
              Редактор расписания{timetable ? ` ID: ${timetable.id}` : ''}
            </h2>
            <p className="mt-0.5 truncate text-xs text-[#64748b]">
              {timetable?.name ?? 'Загрузка расписания…'}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end">
            <button
              type="button"
              onClick={onClose}
              aria-label="Закрыть редактор расписания"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-white hover:text-[#020817]"
              data-no-window-drag
            >
              ×
            </button>
            <button
              type="button"
              onClick={() => setIsAuditOpen(true)}
              disabled={!timetable}
              className="text-[11px] font-normal text-[#a0aec0] transition-colors hover:text-[#64748b] focus:outline-none focus:underline disabled:cursor-not-allowed disabled:opacity-50"
              data-no-window-drag
            >
              История изменений
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-hidden px-5 pb-5">
          {isLoading ? (
            <div className="flex min-h-[320px] items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]" />
                <p className="text-sm text-[#64748b]">Загрузка расписания…</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex min-h-[320px] items-center justify-center px-6 text-center">
              <div>
                <p className="text-sm font-semibold text-[#b42318]">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadTimetable()}
                  className="mt-4 inline-flex h-10 items-center rounded-md border border-[#7aa9c9] bg-white px-4 text-sm font-semibold text-[#245f8a] hover:bg-[#eef7fc]"
                >
                  Повторить
                </button>
              </div>
            </div>
          ) : timetable ? (
            <TimetableEditorClient
              key={timetable.id}
              timetable={timetable}
              mode="dialog"
              onCancel={onClose}
              onMakeWorking={!timetable.isWorking && timetable.status !== 'archived'
                ? () => setIsWorkingAlertOpen(true)
                : undefined}
              isMakingWorking={isMakingWorking}
              onSaved={() => {
                onSaved()
                onClose()
              }}
              onDeleted={() => {
                onDeleted()
                onClose()
              }}
            />
          ) : null}
        </div>

        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
        {timetable ? (
          <ScheduleAuditDialog
            open={isAuditOpen}
            onClose={() => setIsAuditOpen(false)}
            timetableId={timetable.id}
          />
        ) : null}
      </div>
      <Alert
        isOpen={isWorkingAlertOpen}
        title="Сменить рабочее расписание?"
        message={timetable
          ? `Сетка расписания и все редакторы переключатся на «${timetable.name}» (${timetable.academicYear}, ${timetable.semestr === 1 ? 'Осенний' : 'Весенний'}). Действующее расписание и его занятия не изменятся.`
          : ''}
        confirmText="Сделать рабочим"
        type="info"
        isPending={isMakingWorking}
        onConfirm={() => void confirmMakeWorking()}
        onCancel={() => setIsWorkingAlertOpen(false)}
      />
    </div>
  )
}
