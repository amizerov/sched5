'use client'

import { useState } from 'react'
import type { AudienceRegistryItem } from '@/lib/audienceTypes'

type TableGroupsProps = {
  groups: AudienceRegistryItem[]
  totalCount: number
  loading: boolean
  selectedFac: number | null
  planName?: string | null
  subPlanName?: string | null
  timetableName?: string | null
  onOpen: (audienceId: number) => void
  onDelete: (audience: AudienceRegistryItem) => void
}

function audienceStudentCount(audience: AudienceRegistryItem): number {
  return Math.max(0, Number(audience.actualMemberCount ?? 0) || 0)
}

function formatUpdatedAt(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
}

function audienceTypeLabel(type: AudienceRegistryItem['type']): string {
  if (type === 'group') return 'Учебная группа'
  if (type === 'subgroup') return 'Подгруппа'
  if (type === 'stream') return 'Поток'
  return 'Индивидуальный состав'
}

export default function TableGroups({ groups, totalCount, loading, selectedFac, planName, subPlanName, timetableName, onOpen, onDelete }: TableGroupsProps) {
  const [menuId, setMenuId] = useState<number | null>(null)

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
      <div className="flex items-center justify-between border-b border-[#e8edf3] px-5 py-3">
        <h3 className="text-lg font-bold text-[#0b2b50]">Сохранённые составы</h3>
        <span className="rounded-full bg-[var(--app-gold-soft)] px-3 py-1 text-sm font-bold text-[#a06c00]">Всего: {totalCount}</span>
      </div>

      {groups.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <h4 className="text-lg font-bold text-[#0b2b50]">Составы не найдены</h4>
          <p className="mt-2 text-sm text-[#667a96]">Измените фильтры или создайте новый состав.</p>
        </div>
      ) : (
        <div className="max-h-[calc(100vh-410px)] divide-y divide-[#edf0f4] overflow-auto">
          {groups.map((audience) => {
            const count = audienceStudentCount(audience)
            const updatedAt = formatUpdatedAt(audience.updatedAt)
            const rowPlanName = audience.educPlanId && planName ? planName : audience.educPlanId ? `План ID ${audience.educPlanId}` : 'без плана'
            const rowSubPlanName = audience.subPlanId && subPlanName ? subPlanName : audience.subPlanId ? `Подплан ID ${audience.subPlanId}` : 'без подплана'
            const rowTimetableName = audience.timetableId && timetableName ? timetableName : audience.timetableId ? `Расписание ID ${audience.timetableId}` : 'без расписания'
            const course = audience.courseNo ?? (audience.numTerm ? Math.ceil(audience.numTerm / 2) : null)

            return (
              <div
                key={audience.id}
                role="link"
                tabIndex={0}
                onClick={() => onOpen(audience.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    onOpen(audience.id)
                  }
                }}
                className="group relative cursor-pointer px-5 py-4 outline-none transition hover:bg-[var(--app-accent-hover)] focus-visible:bg-[var(--app-accent-hover)] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b7fb3]"
              >
                <div className="flex items-start justify-between gap-5 pr-10">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-base font-bold text-[#0b2b50]">{audience.name}</span>
                      <span className="rounded-full bg-[#e7f1fb] px-2 py-0.5 text-xs font-semibold text-[#2f6f9f]">{audienceTypeLabel(audience.type)}</span>
                      {!audience.timetableId ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Требуется расписание</span> : null}
                      {!audience.isActive ? <span className="rounded-full bg-[#f1f5f9] px-2 py-0.5 text-xs font-semibold text-[#64748b]">Архивный</span> : null}
                      {count === 0 ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Пустой состав</span> : null}
                    </div>
                    <div className="mt-1 text-sm text-[#64748b]">
                      {rowTimetableName} · {rowPlanName} · {rowSubPlanName}
                      {course ? ` · ${course} курс` : ''}{audience.numTerm ? ` · семестр ${audience.numTerm}` : ''}
                    </div>
                    <div className="mt-1 text-xs text-[#667a96]">
                      {audience.usageCount > 0 ? `Используется в ${audience.usageCount} сериях` : 'Не используется в сериях'}
                      {updatedAt ? ` · Изменён ${updatedAt}` : ''}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-lg font-bold text-[#0b2b50]">{count}</div>
                    <div className="text-xs text-[#667a96]">участников</div>
                    {count === 0 && (audience.expectedCount ?? 0) > 0 ? (
                      <div className="mt-1 whitespace-nowrap text-xs text-amber-700">плановая численность: {audience.expectedCount}</div>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={`Дополнительные действия: ${audience.name}`}
                  aria-expanded={menuId === audience.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    setMenuId((current) => current === audience.id ? null : audience.id)
                  }}
                  className="absolute right-3 top-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-xl font-bold text-[#64748b] hover:bg-white hover:text-[#0b2b50]"
                >
                  ⋯
                </button>
                {menuId === audience.id ? (
                  <div className="absolute right-3 top-12 z-20 w-44 overflow-hidden rounded-md border border-[#dbe4ee] bg-white py-1 text-sm shadow-lg" onClick={(event) => event.stopPropagation()}>
                    <button type="button" onClick={() => onOpen(audience.id)} className="block w-full cursor-pointer px-3 py-2 text-left hover:bg-[#f8fafc]">Редактировать</button>
                    <button
                      type="button"
                      onClick={() => { setMenuId(null); onDelete(audience) }}
                      disabled={audience.usageCount > 0}
                      title={audience.usageCount > 0 ? `Используется в ${audience.usageCount} сериях` : undefined}
                      className="block w-full cursor-pointer px-3 py-2 text-left text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-[#94a3b8] disabled:hover:bg-white"
                    >
                      Удалить
                    </button>
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
