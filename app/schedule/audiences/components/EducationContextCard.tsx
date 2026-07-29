'use client'

import { useMemo, useState } from 'react'
import type { AudienceDetail } from '@/lib/audienceTypes'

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
  context: AudienceDetail['educationContext'] | null | undefined
}

type GroupedPlan = {
  planId: number
  planName: string
  subplans: Array<{
    id: number | null
    name: string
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

export default function EducationContextCard({ context }: EducationContextCardProps) {
  const [detailsOpen, setDetailsOpen] = useState(false)

  const groupedPlans = useMemo<GroupedPlan[]>(() => {
    const plans = new Map<number, GroupedPlan>()

    for (const item of context?.plans ?? []) {
      const current = plans.get(item.planId) ?? {
        planId: item.planId,
        planName: item.planName ?? `План ID ${item.planId}`,
        subplans: []
      }
      const subplanId = item.subplanId ?? null
      const subplanName = item.subplanName ?? (subplanId ? `Подплан ID ${subplanId}` : 'Основной подплан')
      const alreadyAdded = current.subplans.some((subplan) => subplan.id === subplanId && subplan.name === subplanName)
      if (!alreadyAdded) current.subplans.push({ id: subplanId, name: subplanName })
      plans.set(item.planId, current)
    }

    return Array.from(plans.values()).sort((left, right) => left.planName.localeCompare(right.planName, 'ru'))
  }, [context?.plans])

  const warnings = useMemo(
    () => Array.from(new Set((context?.warnings ?? []).map((warning) => warning.trim()).filter(Boolean))),
    [context?.warnings]
  )
  const subplanCount = groupedPlans.reduce((total, plan) => total + plan.subplans.length, 0)
  const singleLevel = context?.levelStatus === 'single' ? context.levels[0]?.name : null
  const singleForm = context?.formStatus === 'single' ? context.forms[0]?.name : null

  return (
    <>
      <div className="rounded-lg border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2.5 text-sm text-[#334155] md:col-span-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6b7d95]">
              Уровень образования
            </div>
            <div className="mt-0.5 font-semibold text-[#0b2d55]">
              {educationContextText(context, 'level')}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-[#6b7d95]">
              Форма обучения
            </div>
            <div className="mt-0.5 font-semibold text-[#0b2d55]">
              {educationContextText(context, 'form')}
            </div>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-[#dbe7f3] pt-2 text-xs text-[#52657d]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
            <span><span className="font-semibold text-[#0b2d55]">Планов:</span> {context ? groupedPlans.length : '—'}</span>
            <span><span className="font-semibold text-[#0b2d55]">Подпланов:</span> {context ? subplanCount : '—'}</span>
          </div>
          <button
            type="button"
            aria-label="Показать учебные планы и подпланы состава"
            title="Учебные планы и подпланы"
            onClick={() => setDetailsOpen(true)}
            className="ml-3 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#8fb3d1] bg-white text-[11px] font-bold leading-none text-[#1f6597] transition hover:border-[#2f6f9f] hover:bg-[#eef6fc] focus:outline-none focus:ring-2 focus:ring-[#8fc5e8]"
          >
            i
          </button>
        </div>
      </div>

      {detailsOpen ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/20 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDetailsOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="education-context-dialog-title"
            className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-xl border border-[#d7e2ee] bg-white shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-[#e5edf5] px-4 py-3">
              <div>
                <h3 id="education-context-dialog-title" className="font-semibold text-[#0b2d55]">
                  Учебные планы и подпланы состава
                </h3>
                <div className="mt-1 text-xs text-[#6b7d95]">
                  Планов: {groupedPlans.length} · Подпланов: {subplanCount}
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

            <div className="max-h-[calc(80vh-7rem)] overflow-y-auto p-4 text-sm text-[#334155]">
              {!context ? (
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
                    <div key={plan.planId} className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2">
                      <div className="font-semibold text-[#0b2d55]">{plan.planName}</div>
                      <div className="mt-1 text-xs text-[#6b7d95]">
                        {plan.subplans.length} {pluralizeSubplans(plan.subplans.length)}
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-[#52657d]">
                        {plan.subplans.map((subplan) => (
                          <li key={`${plan.planId}-${subplan.id ?? 'main'}-${subplan.name}`}>• {subplan.name}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              ) : context ? (
                <div className="mt-3 rounded-md border border-[#dbe7f3] bg-[#f8fbff] px-3 py-2 text-[#52657d]">
                  Связанные учебные планы не найдены.
                </div>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-[#e5edf5] px-4 py-3">
              <button
                type="button"
                onClick={() => setDetailsOpen(false)}
                className="rounded-md border border-[#cbd9e6] bg-white px-4 py-2 text-sm font-semibold text-[#334155] hover:bg-[#f8fafc]"
              >
                Закрыть
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
