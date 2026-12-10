'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ResizeHandles, useWindowChrome } from '@/components/modals/windowChrome'
import { getAudienceRelationsAction } from '../actions'
import type { AudienceDetail, AudienceRelationsSummary, AudienceStructurePreview } from '@/lib/audienceTypes'

function educationContextText(
  context: AudienceDetail['educationContext'] | null | undefined,
  kind: 'form' | 'level'
): string {
  if (!context) return '—'
  const status = kind === 'form' ? context.formStatus : context.levelStatus
  const values = kind === 'form' ? context.forms : context.levels
  if (status === 'single') return values[0]?.name ?? '—'
  if (status === 'mixed') return `Смешано: ${values.map((value) => value.name).join(', ')}`
  return '—'
}

type EducationContextCardProps = {
  audienceId?: number | null
  timetableId?: number | null
  context: AudienceDetail['educationContext'] | null | undefined
  preview?: AudienceStructurePreview | null
  previewLoading?: boolean
}

type GroupedPlan = {
  key: string
  planId: number
  planName: string
  subplans: Array<{
    id: number | null
    name: string
    isMain: boolean
  }>
}

function pluralizeSubplans(count: number): string {
  const lastTwo = count % 100
  const last = count % 10
  if (lastTwo >= 11 && lastTwo <= 14) return 'подпланов'
  if (last === 1) return 'подплан'
  if (last >= 2 && last <= 4) return 'подплана'
  return 'подпланов'
}

function audienceTypeLabel(type: AudienceRelationsSummary['overlaps'][number]['type']): string {
  if (type === 'group') return 'Учебная группа'
  if (type === 'subgroup') return 'Подгруппа'
  if (type === 'stream') return 'Поток'
  return 'Индивидуальный состав'
}

function overlapKindLabel(kind: AudienceRelationsSummary['overlaps'][number]['kind']): string {
  if (kind === 'exact') return 'Полное совпадение'
  if (kind === 'strong') return 'Сильное пересечение'
  return 'Частичное пересечение'
}

export default function EducationContextCard({
  audienceId,
  timetableId,
  context,
  preview = null,
  previewLoading = false
}: EducationContextCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [relations, setRelations] = useState<AudienceRelationsSummary | null>(null)
  const [relationsLoading, setRelationsLoading] = useState(false)
  const [relationsError, setRelationsError] = useState<string | null>(null)
  const [showAllSeries, setShowAllSeries] = useState(false)
  const [showAllOverlaps, setShowAllOverlaps] = useState(false)

  const [loadingFrame, setLoadingFrame] = useState(0)

  const requestInFlightRef = useRef(false)
  const requestedRelationsKeyRef = useRef<string | null>(null)
  const activeRequestRelationsKeyRef = useRef<string | null>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 160, y: 120, width: 620, height: 520 },
    minWidth: 520,
    minHeight: 360,
    storageKey: 'audienceEducationContextDialog'
  })

  useEffect(() => {
    setRelations(null)
    setRelationsError(null)
    setShowAllSeries(false)
    setShowAllOverlaps(false)
    setRelationsLoading(false)
    requestInFlightRef.current = false
    requestedRelationsKeyRef.current = null
    activeRequestRelationsKeyRef.current = null
  }, [audienceId, timetableId])

  useEffect(() => {
    if (!relationsLoading) {
      setLoadingFrame(0)
      return
    }

    const timer = window.setInterval(() => {
      setLoadingFrame((current) => (current + 1) % 4)
    }, 120)

    return () => window.clearInterval(timer)
  }, [relationsLoading])

  const loadRelations = useCallback(() => {
    const normalizedAudienceId = Number(audienceId)
    const normalizedTimetableId = Number(timetableId)
    if (!Number.isFinite(normalizedAudienceId) || normalizedAudienceId <= 0) return
    if (!Number.isFinite(normalizedTimetableId) || normalizedTimetableId <= 0) return

    const relationsKey = `${Math.trunc(normalizedAudienceId)}:${Math.trunc(normalizedTimetableId)}`
    if (relations || requestInFlightRef.current || requestedRelationsKeyRef.current === relationsKey) return

    requestInFlightRef.current = true
    requestedRelationsKeyRef.current = relationsKey
    activeRequestRelationsKeyRef.current = relationsKey
    setRelationsLoading(true)
    setRelationsError(null)

    getAudienceRelationsAction(Math.trunc(normalizedAudienceId), Math.trunc(normalizedTimetableId))
      .then((nextRelations) => {
        if (activeRequestRelationsKeyRef.current !== relationsKey) return
        setRelations(nextRelations)
      })
      .catch(() => {
        if (activeRequestRelationsKeyRef.current !== relationsKey) return
        requestedRelationsKeyRef.current = null
        setRelationsError('Не удалось загрузить связи состава.')
      })
      .finally(() => {
        if (activeRequestRelationsKeyRef.current !== relationsKey) return
        activeRequestRelationsKeyRef.current = null
        requestInFlightRef.current = false
        setRelationsLoading(false)
      })
  }, [audienceId, relations, timetableId])

  useEffect(() => {
    loadRelations()
  }, [loadRelations])

  const openDetails = useCallback(() => {
    setDetailsOpen(true)
    loadRelations()
  }, [loadRelations])

  const effectiveContext = preview?.educationContext ?? context
  const effectiveRelations = preview?.relations ?? relations
  const groupedPlans = useMemo<GroupedPlan[]>(() => {
    const plans = new Map<string, GroupedPlan>()

    for (const item of effectiveContext?.plans ?? []) {
      const planKey = `${item.nfirm}:${item.planId}`
      const current = plans.get(planKey) ?? {
        key: planKey,
        planId: item.planId,
        planName: item.planName ?? `План ID ${item.planId}`,
        subplans: []
      }
      const subplanId = item.subplanId ?? null
      const subplanName = item.subplanName ?? (subplanId ? `Подплан ID ${subplanId}` : 'Основной подплан')
      const isMain = item.subplanNumber === 0
      const alreadyAdded = current.subplans.find((subplan) => subplan.id === subplanId && subplan.name === subplanName)
      if (alreadyAdded) alreadyAdded.isMain = alreadyAdded.isMain || isMain
      if ((subplanId != null || preview == null) && !alreadyAdded) current.subplans.push({ id: subplanId, name: subplanName, isMain })
      plans.set(planKey, current)
    }

    return Array.from(plans.values()).sort((left, right) => left.planName.localeCompare(right.planName, 'ru'))
  }, [effectiveContext?.plans, preview])

  const warnings = useMemo(
    () => Array.from(new Set((effectiveContext?.warnings ?? []).map((warning) => warning.trim()).filter(Boolean))),
    [effectiveContext?.warnings]
  )
  const subplanCount = preview?.subplanCount ?? groupedPlans.reduce((total, plan) => total + plan.subplans.length, 0)
  const planCount = preview?.planCount ?? groupedPlans.length
  const singleLevel = effectiveContext?.levelStatus === 'single' ? effectiveContext.levels[0]?.name : null
  const singleForm = effectiveContext?.formStatus === 'single' ? effectiveContext.forms[0]?.name : null
  const hasPersistedAudience = Number.isFinite(Number(audienceId)) && Number(audienceId) > 0 && Number.isFinite(Number(timetableId)) && Number(timetableId) > 0
  const structureCalculated = preview != null || (hasPersistedAudience && context != null)
  
  const loadingFrames = ['--', '/', '|', '\\']
  const loadingSymbol = loadingFrames[loadingFrame]
  const seriesLabel = effectiveRelations && (preview != null || hasPersistedAudience)
      ? String(effectiveRelations.series.length)
      : relationsLoading || previewLoading
        ? loadingSymbol
        : '—'

  const overlapsLabel = effectiveRelations && (preview != null || hasPersistedAudience)
      ? String(effectiveRelations.overlaps.length)
      : relationsLoading || previewLoading
        ? loadingSymbol
        : '—'

  const visibleSeries = (effectiveRelations?.series ?? []).slice(0, showAllSeries ? undefined : 5)
  const visibleOverlaps = (effectiveRelations?.overlaps ?? []).slice(0, showAllOverlaps ? undefined : 5)

  return (
    <>
      <div className="rounded-lg border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2.5 text-sm text-[#334155] md:col-span-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6b7d95]">
              Уровень образования
            </div>
            <div className="mt-0.5 font-semibold text-[#0b2d55]">
              {educationContextText(effectiveContext, 'level')}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6b7d95]">
              Форма обучения
            </div>
            <div className="mt-0.5 font-semibold text-[#0b2d55]">
              {educationContextText(effectiveContext, 'form')}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-[#dbe7f3] pt-2 text-xs text-[#52657d]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span><span className="font-semibold text-[#0b2d55]">Планов:</span> {structureCalculated ? planCount : '—'}</span>
            <span><span className="font-semibold text-[#0b2d55]">Подпланов:</span> {structureCalculated ? subplanCount : '—'}</span>
            <span><span className="font-semibold text-[#0b2d55]">Занятий:</span> {seriesLabel}</span>
            <span><span className="font-semibold text-[#0b2d55]">Пересечений:</span> {overlapsLabel}</span>
          </div>
          <button
            type="button"
            aria-label="Показать учебный контекст состава"
            title="Учебный контекст состава"
            onClick={openDetails}
            className="ml-3 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#8fb3d1] bg-white text-[11px] font-bold leading-none text-[#1f6597] transition hover:border-[#2f6f9f] hover:bg-[#eef6fc] focus:outline-none focus:ring-2 focus:ring-[#8fc5e8]"
          >
            i
          </button>
        </div>
      </div>

      {detailsOpen ? (
        <div
          className="fixed inset-0 z-[160]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailsOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="education-context-dialog-title"
            className="relative z-10 flex flex-col overflow-hidden rounded-xl border border-[#d7e2ee] bg-white shadow-2xl"
            style={windowStyle}
          >
            <div
              className="flex cursor-default select-none items-start justify-between border-b border-[#e5edf5] bg-[#f8f5e7] px-4 py-3"
              onMouseDown={handleHeaderMouseDown}
            >
              <div>
                <h3 id="education-context-dialog-title" className="font-semibold text-[#0b2d55]">
                  Учебный контекст состава
                </h3>
                <div className="mt-1 text-xs text-[#6b7d95]">
                  Планов: {structureCalculated ? planCount : '—'} · Подпланов: {structureCalculated ? subplanCount : '—'} · Занятий: {seriesLabel} · Пересечений: {overlapsLabel}
                </div>
              </div>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setDetailsOpen(false)}
                className="ml-3 inline-flex h-7 w-7 items-center justify-center rounded-md text-lg leading-none text-[#6b7d95] hover:bg-[#f1f5f9] hover:text-[#0b2d55]"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 text-sm text-[#334155]">
              {!effectiveContext ? (
                <div className="rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                  Контекст состава будет рассчитан после первого сохранения.
                </div>
              ) : null}

              {singleForm && singleLevel ? (
                <div className="rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-sm text-[#52657d]">
                  Форма обучения — {singleForm.toLowerCase()}, уровень образования — {singleLevel.toLowerCase()}.
                </div>
              ) : null}

              {warnings.length ? (
                <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <div className="font-semibold">Есть замечания к учебному контексту</div>
                  <ul className="mt-2 space-y-1 border-t border-amber-200 pt-2">
                    {warnings.map((warning) => (
                      <li key={warning}>• {warning}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {groupedPlans.length ? (
                <div className="mt-3 grid gap-2">
                  {groupedPlans.map((plan) => (
                    <div key={plan.key} className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2">
                      <div className="font-semibold text-[#0b2d55]">{plan.planName}</div>
                      <div className="mt-1 text-xs text-[#6b7d95]">
                        {plan.subplans.length} {pluralizeSubplans(plan.subplans.length)}
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-[#52657d]">
                        {plan.subplans.map((subplan) => (
                          <li key={`${plan.planId}-${subplan.id ?? 'main'}-${subplan.name}`}>
                            • {subplan.name}
                            {subplan.isMain ? (
                              <span className="ml-2 rounded-full bg-[#e8f3fb] px-2 py-0.5 text-[10px] font-semibold text-[#1f6597]">
                                основной подплан
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                      {plan.subplans.length > 0 && !plan.subplans.some((subplan) => subplan.isMain) ? (
                        <div className="mt-2 text-xs text-amber-700">Основной подплан не определён.</div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : effectiveContext ? (
                <div className="mt-3 rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                  Связанные учебные планы не найдены.
                </div>
              ) : null}

              {relationsLoading || previewLoading ? (
                <div className="mt-3 rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                  Загрузка связей состава...
                </div>
              ) : null}

              {relationsError ? (
                <div className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">
                  {relationsError}
                </div>
              ) : null}

              <section className="mt-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-[#0b2d55]">
                    Используется в занятиях: {effectiveRelations ? effectiveRelations.series.length : '—'}
                  </h4>
                  {effectiveRelations && effectiveRelations.series.length > 5 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllSeries((value) => !value)}
                      className="text-xs font-semibold text-[#1f6597] hover:text-[#0b2d55]"
                    >
                      {showAllSeries ? 'Свернуть' : 'Показать все'}
                    </button>
                  ) : null}
                </div>

                {effectiveRelations && effectiveRelations.series.length === 0 ? (
                  <div className="mt-2 rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                    Состав пока не используется в занятиях.
                  </div>
                ) : null}

                {visibleSeries.length ? (
                  <div className="mt-2 grid gap-2">
                    {visibleSeries.map((series) => (
                      <div key={series.seriesId} className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2">
                        <Link
                          href={`/schedule/series/${series.seriesId}`}
                          className="font-semibold text-[#1f6597] hover:text-[#0b2d55] hover:underline"
                        >
                          {series.subjectName || series.name} — {series.lessonType}
                        </Link>
                        <div className="mt-1 text-xs text-[#6b7d95]">
                          {series.commonMemberCount != null
                            ? `${series.commonMemberCount} общих студентов`
                            : series.timetableName ?? 'Расписание не указано'}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>

              <section className="mt-4">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-[#0b2d55]">
                    Пересекается с составами: {effectiveRelations ? effectiveRelations.overlaps.length : '—'}
                  </h4>
                  {effectiveRelations && effectiveRelations.overlaps.length > 5 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllOverlaps((value) => !value)}
                      className="text-xs font-semibold text-[#1f6597] hover:text-[#0b2d55]"
                    >
                      {showAllOverlaps ? 'Свернуть' : 'Показать все'}
                    </button>
                  ) : null}
                </div>

                {effectiveRelations && effectiveRelations.overlaps.length === 0 ? (
                  <div className="mt-2 rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                    Пересечений по участникам не найдено.
                  </div>
                ) : null}

                {visibleOverlaps.length ? (
                  <div className="mt-2 grid gap-2">
                    {visibleOverlaps.map((overlap) => (
                      <div key={overlap.audienceId} className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <Link
                              href={`/groups/${overlap.audienceId}`}
                              className="font-semibold text-[#1f6597] hover:text-[#0b2d55] hover:underline"
                            >
                              {overlap.name}
                            </Link>
                            <div className="mt-1 text-xs text-[#52657d]">
                              {overlap.commonMemberCount} общих студентов из {overlap.currentMemberCount} · {overlap.overlapPercent}%
                            </div>
                            <div className="mt-1 text-xs text-[#6b7d95]">
                              {audienceTypeLabel(overlap.type)}
                            </div>
                          </div>
                          <span className="rounded-full bg-[#edf5fb] px-2 py-1 text-[11px] font-semibold text-[#1f6597]">
                            {overlapKindLabel(overlap.kind)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </section>
            </div>

            <div className="flex shrink-0 justify-end border-t border-[#e5edf5] bg-[#f8f5e7] px-4 py-3">
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="rounded-md border border-[#cbd9e6] bg-white px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc]"
              >
                Закрыть
              </button>
            </div>
            <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
          </div>
        </div>
      ) : null}
    </>
  )
}
