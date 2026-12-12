'use client'

import { useEffect, useRef } from 'react'
import type {
  EducPlanCoverageExplanation,
  PlanFlowCoverageExplanation,
  PlanFlowCoverageGroupDetail
} from '@/lib/plan-flow-types'

export type CoverageSummary = {
  title: string
  name: string
  coveragePercent: number | null
  plannedGroupHours: number
  coveredGroupHours: number
  coverageReason: string | null
}

type Props = {
  open: boolean
  onClose: () => void
  load?: PlanFlowCoverageExplanation | null
  loads?: PlanFlowCoverageExplanation[]
  plan?: EducPlanCoverageExplanation | null
  summary?: CoverageSummary | null
  isPlanLoading?: boolean
}

function formatHours(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

function formatPercent(value: number | null): string {
  return value == null || !Number.isFinite(value) ? 'Не определено' : `${value}%`
}

function CoverageSummaryContent({ summary }: { summary: CoverageSummary }) {
  const { coveragePercent, coverageReason, coveredGroupHours, plannedGroupHours } = summary
  const groupsNotDefined = coverageReason === 'target-groups-not-defined'
  const unavailableMessage = coverageReason === 'coverage-load-failed'
    ? 'Не удалось загрузить данные для расчёта.'
    : groupsNotDefined
      ? 'Не удалось определить учебные группы для расчёта.'
      : 'Пока нет данных, чтобы рассчитать процент.'
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-[#020817]">{summary.title}</h2>
        <p className="mt-1 text-sm text-[#64748b]">{summary.name}</p>
      </div>
      {coveragePercent != null ? (
        <div className="rounded-lg bg-[#edf4fb] p-3">
          <div className="text-xl font-bold text-[#2f6f9f]">{formatPercent(coveragePercent)}</div>
          <p className="mt-1 text-sm text-[#334155]">Покрыто {formatHours(coveredGroupHours)} из {formatHours(plannedGroupHours)} группо-часов.</p>
        </div>
      ) : (
        <p className="text-sm text-[#334155]">{unavailableMessage}</p>
      )}
      {coveragePercent != null && coverageReason ? (
        <p className="text-sm text-[#475569]">{groupsNotDefined
          ? 'По части нагрузок учебные группы пока не определены. Эти нагрузки не вошли в расчёт.'
          : 'Для части нагрузок покрытие пока не определено. Эти нагрузки не вошли в расчёт.'}</p>
      ) : null}
    </div>
  )
}

function audienceSummary(audience: PlanFlowCoverageExplanation['audiences'][number]): {
  groups: string
  hours: string
} {
  const count = audience.groupCount ?? audience.groupIds.length
  const unresolved = audience.status === 'indeterminate' && count === 0
  return {
    groups: unresolved ? '—' : `${count}`,
    hours: unresolved ? '— / — ч.' : `${formatHours(audience.coveredHours)} / ${formatHours(audience.requiredHours)} ч.`
  }
}

function statusLabel(status: PlanFlowCoverageGroupDetail['status']): string {
  if (status === 'covered') return 'полное'
  if (status === 'partial') return 'частичное'
  if (status === 'uncovered') return 'нет'
  return 'не определено'
}

function GroupRows({ groups }: { groups: PlanFlowCoverageGroupDetail[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[#e2e8f0]">
      <table className="w-full min-w-[680px] text-sm">
        <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wider text-[#64748b]">
          <tr>
            <th className="px-3 py-2">Группа</th>
            <th className="px-3 py-2">План</th>
            <th className="px-3 py-2">Факт</th>
            <th className="px-3 py-2">Покрыто</th>
            <th className="px-3 py-2">Недостает</th>
            <th className="px-3 py-2">Статус</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2e8f0]">
          {groups.map((group) => (
            <tr key={group.groupKey ?? group.groupId}>
              <td className="px-3 py-2 font-medium text-[#020817]" title={`Технический идентификатор: ${group.groupId}`}>
                {group.groupName}
              </td>
              <td className="px-3 py-2">{formatHours(group.requiredHours)} ч.</td>
              <td className="px-3 py-2">{formatHours(group.actualHours)} ч.</td>
              <td className="px-3 py-2">{formatPercent(group.coveragePercent)}</td>
              <td className="px-3 py-2">{formatHours(group.missingHours)} ч.</td>
              <td className="px-3 py-2">{statusLabel(group.status)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LoadExplanation({ explanation }: { explanation: PlanFlowCoverageExplanation }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#020817]">Покрытие учебной нагрузки</h2>
        <p className="mt-1 text-sm text-[#64748b]">
          {explanation.subjectName} · {explanation.classTypeName} · {explanation.course} курс · {explanation.subPlanName || `подплан ${explanation.subPlanId}`}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-[#edf4fb] p-3"><div className="text-xs text-[#64748b]">Покрытие</div><div className="mt-1 text-xl font-bold text-[#2f6f9f]">{formatPercent(explanation.coveragePercent)}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Целевые группы</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.targetGroupCount}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Полностью</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.fullyCoveredGroupCount}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Частично / нет</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.partiallyCoveredGroupCount} / {explanation.uncoveredGroupCount}</div></div>
      </div>

      {explanation.lessonCount === 0 && explanation.coveragePercent === 0 ? (
        <div className="rounded-lg border border-[#dbe7f2] bg-[#f8fafc] p-3 text-sm text-[#475569]">Занятия ещё не созданы. Покрытие — 0%.</div>
      ) : null}

      {explanation.recommendations.length > 0 ? (
        <div className="rounded-lg border border-[#f1d6a5] bg-[#fffaf0] p-3 text-sm text-[#6b4f1d]">
          <h3 className="font-semibold">Что проверить</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">{explanation.recommendations.map((item) => <li key={item}>{item}</li>)}</ul>
        </div>
      ) : null}

      {explanation.audiences.length > 0 ? (
        <div>
          <h3 className="mb-2 font-semibold text-[#020817]">Потоки и составы слушателей</h3>
          <div className="space-y-2">
            {explanation.audiences.map((audience, index) => (
              <details key={`${audience.seriesId ?? 'no-series'}-${index}`} className="rounded-lg border border-[#e2e8f0] bg-white">
                <summary className="cursor-pointer list-none px-3 py-2 text-sm">
                  <span className="font-medium">{audience.audienceNames.join(', ') || 'Состав не указан'}</span>
                  <span className="ml-2 text-[#64748b]">{audienceSummary(audience).groups} гр. · {audienceSummary(audience).hours} · {formatPercent(audience.coveragePercent)}</span>
                </summary>
                <div className="border-t border-[#e2e8f0] p-3"><GroupRows groups={audience.groups} /></div>
              </details>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <h3 className="mb-2 font-semibold text-[#020817]">Группы</h3>
        {explanation.groups.length > 0 ? <GroupRows groups={explanation.groups} /> : <p className="text-sm text-[#64748b]">Детализация групп недоступна.</p>}
      </div>

      <div className="rounded-lg border border-[#dbe7f2] bg-[#f8fafc] p-3 text-sm text-[#334155]">
        <div><span className="font-semibold">Формула:</span> покрытые группо-часы / нормативные группо-часы × 100</div>
        <div className="mt-1"><span className="font-semibold">Подстановка:</span> {formatHours(explanation.coveredGroupHours)} / {formatHours(explanation.requiredGroupHours)} × 100 = {formatPercent(explanation.coveragePercent)}</div>
        <div className="mt-1">Фактически размещено: {formatHours(explanation.actualGroupHours)} группо-ч.; превышение: {formatHours(explanation.excessGroupHours)} группо-ч.</div>
      </div>
    </div>
  )
}

function PlanExplanation({ explanation }: { explanation: EducPlanCoverageExplanation }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#020817]">Покрытие учебного плана</h2>
        <p className="mt-1 text-sm text-[#64748b]">{explanation.educPlanName}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-[#edf4fb] p-3"><div className="text-xs text-[#64748b]">Покрытие</div><div className="mt-1 text-xl font-bold text-[#2f6f9f]">{formatPercent(explanation.coveragePercent)}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Нагрузок</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.loadCount}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Полностью</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.fullyCoveredLoadCount}</div></div>
        <div className="rounded-lg bg-[#f8fafc] p-3"><div className="text-xs text-[#64748b]">Частично / нет</div><div className="mt-1 text-xl font-bold text-[#020817]">{explanation.partiallyCoveredLoadCount} / {explanation.uncoveredLoadCount}</div></div>
      </div>
      <div className="rounded-lg border border-[#dbe7f2] bg-[#f8fafc] p-3 text-sm text-[#334155]">
        В расчёт вошло нагрузок: {explanation.loadCount - explanation.indeterminateLoadCount} из {explanation.loadCount}. Покрытие не определено для {explanation.indeterminateLoadCount}.
      </div>
      <div className="overflow-x-auto rounded-lg border border-[#e2e8f0]">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-[#f8fafc] text-left text-xs uppercase tracking-wider text-[#64748b]"><tr><th className="px-3 py-2">Дисциплина</th><th className="px-3 py-2">Вид</th><th className="px-3 py-2">Группо-часы</th><th className="px-3 py-2">Покрытие</th></tr></thead>
          <tbody className="divide-y divide-[#e2e8f0]">{explanation.loads.map((load, index) => <tr key={`${load.subjectName}-${load.subPlanId}-${index}`}><td className="px-3 py-2 font-medium">{load.subjectName}</td><td className="px-3 py-2">{load.classTypeName}</td><td className="px-3 py-2">{formatHours(load.coveredGroupHours)} / {formatHours(load.requiredGroupHours)}</td><td className="px-3 py-2 font-semibold">{formatPercent(load.coveragePercent)}</td></tr>)}</tbody>
        </table>
      </div>
      {explanation.recommendations.length > 0 ? <div className="rounded-lg border border-[#f1d6a5] bg-[#fffaf0] p-3 text-sm text-[#6b4f1d]"><h3 className="font-semibold">Что проверить</h3><ul className="mt-1 list-disc space-y-1 pl-5">{explanation.recommendations.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
    </div>
  )
}

export default function CoverageExplanationDialog({ open, onClose, load, loads = [], plan, summary, isPlanLoading }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const visible = open && Boolean(load || loads.length > 0 || plan || summary)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!visible || !dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [visible])

  const closeDialog = () => {
    dialogRef.current?.close()
    onClose()
  }

  if (!visible) return null
  return (
    <dialog
      ref={dialogRef}
      className={`m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-xl border border-[#dbe7f2] bg-white p-0 shadow-2xl backdrop:bg-[#0f172a]/35 ${summary ? 'max-w-lg has-[details[open]]:max-w-5xl' : 'max-w-5xl'}`}
      aria-label="Пояснение покрытия"
      onCancel={(event) => { event.preventDefault(); closeDialog() }}
      onMouseDown={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        closeDialog()
      }}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex shrink-0 items-center justify-between border-b border-[#e2e8f0] bg-white px-6 py-3">
          <span className="text-sm font-semibold text-[#334155]">Пояснение покрытия</span>
          <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-md text-2xl leading-none text-[#64748b] hover:bg-[#f1f5f9] hover:text-[#020817]" onClick={closeDialog} aria-label="Закрыть" title="Закрыть">×</button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {summary ? (
            <div className="space-y-4">
              <CoverageSummaryContent summary={summary} />
              {isPlanLoading ? <p className="text-sm text-[#64748b]" role="status">Загрузка нагрузок…</p> : null}
              {plan ? (
                <details className="rounded-lg border border-[#dbe7f2]">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-[#315f85]">Нагрузки учебного плана</summary>
                  <div className="p-3"><PlanExplanation explanation={plan} /></div>
                </details>
              ) : isPlanLoading === false ? (
                <p className="text-sm text-[#64748b]">Подробности по нагрузкам недоступны.</p>
              ) : null}
            </div>
          ) : load ? <LoadExplanation explanation={load} /> : loads.length > 0 ? <div className="space-y-8">{loads.map((item, index) => <LoadExplanation key={`${item.subjectName}-${item.subPlanId}-${index}`} explanation={item} />)}</div> : plan ? <PlanExplanation explanation={plan} /> : null}
        </div>
        <div className="flex shrink-0 justify-end border-t border-[#e2e8f0] bg-white px-6 py-3"><button type="button" className="rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#315f85]" onClick={closeDialog}>Закрыть</button></div>
      </div>
    </dialog>
  )
}
