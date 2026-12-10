'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ErrorCloud } from '@/components/InfoCloud'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import {
  attachPlanLoadToExistingSeries,
  listCompatibleSeriesForPlanLoad,
  type CompatibleSeriesCandidate,
  type CompatibleSeriesInput
} from '@/app/schedule/series/actions'

type Props = {
  open: boolean
  input: (CompatibleSeriesInput & { subjectName: string }) | null
  onClose: () => void
  onAttached: (seriesId: number) => void
}

export default function CompatibleSeriesPicker({ open, input, onClose, onAttached }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<CompatibleSeriesCandidate[]>([])
  const [loading, setLoading] = useState(false)
  const [attachingId, setAttachingId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 0, y: 0, width: 720, height: 540 },
    minWidth: 620,
    minHeight: 460,
    storageKey: 'compatibleSeriesPicker'
  })
  const inputKey = input ? JSON.stringify([
    input.timetableId, input.facultyId, input.educPlanId, input.subPlanId,
    input.subPlanNumber, input.compTermId, input.subjectId, input.classTypeId,
    input.hoursPerWeek, input.weeksCount, input.academicYearStart, input.kurs,
    input.semestr, input.formEducId, input.typeBusinessId, input.preferredPrepodId
  ]) : ''

  useEffect(() => {
    if (!open || !input) return
    let cancelled = false
    setLoading(true)
    setError(null)
    listCompatibleSeriesForPlanLoad(input)
      .then((result) => { if (!cancelled) setItems(result) })
      .catch((reason) => {
        if (!cancelled) {
          setItems([])
          setError(reason instanceof Error ? reason.message : 'Не удалось загрузить совместимые занятия')
        }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [inputKey, open])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && attachingId == null) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [attachingId, onClose, open])

  if (!open || !input || typeof document === 'undefined') return null

  const attach = async (candidate: CompatibleSeriesCandidate) => {
    if (!candidate.canAttach || attachingId != null) return
    setAttachingId(candidate.seriesId)
    setError(null)
    try {
      const result = await attachPlanLoadToExistingSeries({ ...input, seriesId: candidate.seriesId })
      if (!result.success) {
        setError(result.message)
        return
      }
      onAttached(candidate.seriesId)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось присоединить нагрузку к занятию')
    } finally {
      setAttachingId(null)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-black/35">
      <ErrorCloud
        isVisible={Boolean(error)}
        message={error ?? ''}
        onClose={() => setError(null)}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="compatible-series-title"
        className="absolute flex flex-col overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-2xl"
        style={windowStyle}
      >
        <header
          className="flex shrink-0 select-none items-center justify-between border-b border-[#e2e8f0] bg-[#fffdf2] px-5 py-3"
          onMouseDown={handleHeaderMouseDown}
        >
          <div>
            <h2 id="compatible-series-title" className="text-lg font-bold text-[#0b2b50]">Совместимые занятия</h2>
            <p className="mt-0.5 text-xs text-[#64748b]">{input.subjectName} · {input.hoursPerWeek} ч/нед · {input.weeksCount} нед.</p>
          </div>
          <button type="button" onClick={onClose} disabled={attachingId != null} aria-label="Закрыть" className="flex h-9 w-9 items-center justify-center rounded-md text-xl text-[#64748b] hover:bg-white">×</button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[#f8fafc] p-4">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-[#64748b]">Загрузка совместимых занятий…</div>
          ) : items.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-[#64748b]">
              Совместимых занятий не найдено. Можно добавить отдельное занятие.
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((candidate) => (
                <article key={candidate.seriesId} className="rounded-lg border border-[#dbe4ee] bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-[#0b2b50]">{candidate.seriesName || `Занятие №${candidate.seriesId}`}</h3>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${candidate.compatibility === 'full' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                          {candidate.compatibility === 'full' ? 'полностью совместима' : 'требует проверки'}
                        </span>
                      </div>
                      <div className="mt-2 grid gap-x-5 gap-y-1 text-sm text-[#475569] sm:grid-cols-2">
                        <span>Подплан: {candidate.subPlanName || candidate.subPlanId || 'общее занятие'}</span>
                        <span>Преподаватель: {candidate.prepodName || 'не назначен'}</span>
                        <span>Слушателей: {candidate.currentStudentCount} → {candidate.studentCountAfterAttach}</span>
                        <span>Аудитория: {candidate.roomNames || 'не назначена'}{candidate.roomCapacity ? ` · ${candidate.roomCapacity} мест` : ''}</span>
                      </div>
                      <p className="mt-2 text-xs text-[#64748b]">{candidate.scheduleText || 'Занятия ещё не размещены'}</p>
                      {candidate.warning ? <p className="mt-2 text-xs font-medium text-amber-700">{candidate.warning}</p> : null}
                    </div>
                    <button
                      type="button"
                      disabled={!candidate.canAttach || attachingId != null}
                      onClick={() => attach(candidate)}
                      className="h-10 shrink-0 rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#9fc5dc]"
                    >
                      {attachingId === candidate.seriesId ? 'Присоединение…' : `Присоединить ${candidate.targetStudentCount - candidate.alreadyIncludedCount} слуш.`}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <footer className="flex shrink-0 justify-end border-t border-[#e2e8f0] bg-[#fffdf2] px-4 py-3">
          <button type="button" onClick={onClose} disabled={attachingId != null} className="h-10 rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817]">Отмена</button>
        </footer>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  , document.body)
}
