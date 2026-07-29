'use client'

import { useMemo } from 'react'
import type { AudienceDetail } from '@/lib/audienceTypes'

function educationContextText(
  context: AudienceDetail['educationContext'] | null | undefined,
  kind: 'form' | 'level'
): string {
  if (!context) return 'Будет рассчитано после сохранения'
  const status = kind === 'form' ? context.formStatus : context.levelStatus
  const values = kind === 'form' ? context.forms : context.levels
  if (status === 'single') return values[0]?.name ?? 'Определено'
  if (status === 'mixed') return `Смешано: ${values.map((value) => value.name).join(', ')}`
  return 'Не удалось определить по учебным планам'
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

export default function EducationContextCard({ context }: EducationContextCardProps) {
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
    <div className="rounded-lg border border-[#dbe7f3] bg-[#f8fbff] p-3 text-sm text-[#334155] md:col-span-2">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6b7d95]">
            Уровень образования
          </div>
          <div className="mt-1 font-semibold text-[#0b2d55]">
            {educationContextText(context, 'level')}
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-[#6b7d95]">
            Форма обучения
          </div>
          <div className="mt-1 font-semibold text-[#0b2d55]">
            {educationContextText(context, 'form')}
          </div>
        </div>
      </div>

      {groupedPlans.length ? (
        <div className="mt-3 rounded-md border border-[#dbe7f3] bg-white px-3 py-2 text-xs text-[#52657d]">
          <div className="font-semibold text-[#0b2d55]">
            Учебных планов: {groupedPlans.length} · Подпланов: {subplanCount}
          </div>
          {singleForm && singleLevel ? (
            <div className="mt-1">
              Все учебные планы и подпланы состава: форма обучения — {singleForm.toLowerCase()}, уровень образования — {singleLevel.toLowerCase()}.
            </div>
          ) : null}
        </div>
      ) : null}

      {warnings.length ? (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <div className="font-semibold">
            Не удалось определить уровень образования автоматически.
          </div>
          <div className="mt-1 text-amber-800">
            Проверьте настройки одного или нескольких учебных планов и подпланов.
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer font-semibold text-amber-800">
              Показать подробности
            </summary>
            <ul className="mt-2 max-h-32 space-y-1 overflow-auto border-t border-amber-200 pt-2">
              {warnings.map((warning) => (
                <li key={warning}>• {warning}</li>
              ))}
            </ul>
          </details>
        </div>
      ) : null}

      {groupedPlans.length ? (
        <details className="mt-3 text-xs text-[#52657d]">
          <summary className="cursor-pointer font-semibold text-[#2f6f9f]">
            Показать учебные планы и подпланы
          </summary>
          <div className="mt-2 grid gap-2">
            {groupedPlans.map((plan) => (
              <div key={plan.planId} className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2">
                <div className="font-semibold text-[#0b2d55]">{plan.planName}</div>
                <div className="mt-1 text-[#6b7d95]">
                  {plan.subplans.length} {plan.subplans.length === 1 ? 'подплан' : plan.subplans.length < 5 ? 'подплана' : 'подпланов'}
                </div>
                <ul className="mt-1 space-y-1">
                  {plan.subplans.map((subplan) => (
                    <li key={`${plan.planId}-${subplan.id ?? 'main'}-${subplan.name}`}>• {subplan.name}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  )
}
