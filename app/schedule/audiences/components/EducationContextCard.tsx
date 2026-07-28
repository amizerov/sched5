'use client'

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

export default function EducationContextCard({ context }: EducationContextCardProps) {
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

      {context?.warnings?.length ? (
        <ul className="mt-3 space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {context.warnings.map((warning, index) => (
            <li key={`${warning}-${index}`}>{warning}</li>
          ))}
        </ul>
      ) : null}

      {context?.plans?.length ? (
        <details className="mt-3 text-xs text-[#52657d]">
          <summary className="cursor-pointer font-semibold text-[#2f6f9f]">
            Показать учебные планы, из которых рассчитан контекст
          </summary>
          <div className="mt-2 grid gap-2">
            {context.plans.map((plan, index) => (
              <div
                key={`${plan.sourceType}-${plan.sourceId ?? index}-${plan.planId}-${plan.subplanId ?? 0}`}
                className="rounded-md border border-[#dbe7f3] bg-white px-3 py-2"
              >
                <div className="font-semibold text-[#0b2d55]">
                  {plan.planName ?? `План ID ${plan.planId}`}
                </div>
                <div>
                  {plan.subplanName ?? (plan.subplanId ? `Подплан ID ${plan.subplanId}` : 'Основной подплан')}
                </div>
                <div>
                  Форма: {plan.formName ?? 'не определена'} · Уровень: {plan.levelName ?? 'не определён'}
                </div>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  )
}
