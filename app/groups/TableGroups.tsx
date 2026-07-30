'use client'

import type { AudienceRegistryItem } from '@/lib/audienceTypes'

type TableGroupsProps = {
  groups: AudienceRegistryItem[]
  totalCount: number
  loading: boolean
  selectedFac: number | null
  query?: string | null
  onOpen: (audienceId: number) => void
  onQueryChange: (value: string) => void
  onCreate: () => void
  createDisabled?: boolean
  createDisabledReason?: string
}

function audienceStudentCount(audience: AudienceRegistryItem): number {
  return Math.max(0, Number(audience.actualMemberCount ?? 0) || 0)
}

function audienceCourseLabel(audience: AudienceRegistryItem): string {
  const course = Number(audience.courseNo)
  if (Number.isFinite(course) && course > 0) return String(course)

  const term = Number(audience.numTerm)
  if (Number.isFinite(term) && term > 0) return String(Math.ceil(term / 2))

  return '—'
}

function audienceTypeLabel(type: AudienceRegistryItem['type']): string {
  if (type === 'group') return 'Учебная группа'
  if (type === 'subgroup') return 'Подгруппа'
  if (type === 'stream') return 'Поток'
  return 'Индивидуальный состав'
}

export default function TableGroups({ groups, totalCount, loading, selectedFac, query, onOpen, onQueryChange, onCreate, createDisabled = false, createDisabledReason }: TableGroupsProps) {
  const safeQuery = query ?? ''

  if (loading) {
    return (
      <div className="rounded-lg border border-[var(--app-border)] bg-white/92 py-12 text-center shadow-[var(--app-shadow-lg)]">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]" />
        <p className="mt-3 text-sm font-medium text-[#667a96]">Загрузка сохранённых составов...</p>
      </div>
    )
  }

  if (selectedFac == null) {
    return <div className="rounded-lg border border-[var(--app-border)] bg-white/92 px-6 py-12 text-center text-[#667a96]">Выберите факультет, чтобы увидеть составы слушателей.</div>
  }

  return (
    <section className="overflow-hidden rounded-lg border border-[var(--app-border)] bg-white/92 shadow-[var(--app-shadow-lg)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e8edf3] px-5 py-3">
        <h3 className="text-lg font-bold text-[#0b2b50]">Сохранённые составы</h3> Всего: {totalCount}
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          <input
            value={safeQuery}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Поиск по названию"
            aria-label="Поиск по названию состава"
            className="h-9 w-full max-w-md rounded-md border border-[#d7dee8] bg-white px-3 text-sm text-[#0b2b50] outline-none focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20"
          />
          <button
            type="button"
            onClick={onCreate}
            disabled={createDisabled}
            title={createDisabledReason}
            className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:opacity-50"
          >
            + Новый состав
          </button>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <h4 className="text-lg font-bold text-[#0b2b50]">Составы не найдены</h4>
          <p className="mt-2 text-sm text-[#667a96]">Измените фильтры или создайте новый состав.</p>
        </div>
      ) : (
        <div className="max-h-[calc(100vh-380px)] overflow-auto">
          <table className="w-full min-w-[1060px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[#f8fafc] text-left text-xs font-bold uppercase tracking-wide text-[#667a96] shadow-[0_1px_0_#e2e8f0]">
              <tr>
                <th className="px-5 py-2.5">Название</th>
                <th className="w-40 px-4 py-2.5">Тип</th>
                <th className="w-20 px-4 py-2.5 text-right">Курс</th>
                <th className="w-32 px-4 py-2.5">Уровень обр.</th>
                <th className="w-32 px-4 py-2.5">Форма обуч.</th>
                <th className="w-28 px-4 py-2.5 text-right">Планы/пп</th>
                <th className="w-32 px-4 py-2.5 text-right">Студенты</th>
                <th className="w-24 px-4 py-2.5 text-right">Серии</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f4]">
              {groups.map((audience) => {
                const count = audienceStudentCount(audience)
                return (
                  <tr
                    key={audience.id}
                    tabIndex={0}
                    onClick={() => onOpen(audience.id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        onOpen(audience.id)
                      }
                    }}
                    className="cursor-pointer outline-none hover:bg-[var(--app-accent-hover)] focus-visible:bg-[var(--app-accent-hover)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b7fb3]"
                  >
                    <td className="px-5 py-3">
                      <div className="font-semibold text-[#0b2b50]">{audience.name}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {!audience.timetableId ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Без расписания</span> : null}
                        {!audience.isActive ? <span className="rounded bg-[#f1f5f9] px-1.5 py-0.5 text-[11px] font-semibold text-[#64748b]">Архивный</span> : null}
                        {count === 0 ? <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Пустой</span> : null}
                        {audience.type === 'stream' && audience.subPlanCount > 1 ? <span className="rounded bg-[#e7f2fb] px-1.5 py-0.5 text-[11px] font-semibold text-[#2f6f9f]">осн. пп</span> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#334155]">{audienceTypeLabel(audience.type)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0b2b50]">{audienceCourseLabel(audience)}</td>
                    <td className="px-4 py-3 text-[#334155]">{audience.educationLevelName ?? '—'}</td>
                    <td className="px-4 py-3 text-[#334155]">{audience.educationFormName ?? '—'}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0b2b50]">{audience.planCount}/{audience.subPlanCount}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0b2b50]">{count}/{audience.groupCount}гр</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0b2b50]">{audience.usageCount}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
