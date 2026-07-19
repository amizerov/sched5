'use client'

import { useState } from 'react'
import type { AudienceRegistryItem } from '@/lib/audienceTypes'

type TableGroupsProps = {
  groups: AudienceRegistryItem[]
  totalCount: number
  loading: boolean
  selectedFac: number | null
  onOpen: (audienceId: number) => void
  onDelete: (audience: AudienceRegistryItem) => void
}

function audienceStudentCount(audience: AudienceRegistryItem): number {
  return Math.max(0, Number(audience.actualMemberCount ?? 0) || 0)
}

function audienceTypeLabel(type: AudienceRegistryItem['type']): string {
  if (type === 'group') return 'Учебная группа'
  if (type === 'subgroup') return 'Подгруппа'
  if (type === 'stream') return 'Поток'
  return 'Индивидуальный состав'
}

export default function TableGroups({ groups, totalCount, loading, selectedFac, onOpen, onDelete }: TableGroupsProps) {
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
        <div className="max-h-[calc(100vh-380px)] overflow-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[#f8fafc] text-left text-xs font-bold uppercase tracking-wide text-[#667a96] shadow-[0_1px_0_#e2e8f0]">
              <tr>
                <th className="px-5 py-2.5">Название</th>
                <th className="w-40 px-4 py-2.5">Тип</th>
                <th className="px-4 py-2.5">Источник</th>
                <th className="w-28 px-4 py-2.5 text-right">Участников</th>
                <th className="w-32 px-4 py-2.5">Использование</th>
                <th className="w-16 px-3 py-2.5 text-center">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf0f4]">
              {groups.map((audience) => {
                const count = audienceStudentCount(audience)
                const source = audience.sourceGroupName || audience.groups.map((group) => group.groupName).join(', ') || 'Ручной состав'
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
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#334155]">{audienceTypeLabel(audience.type)}</td>
                    <td className="max-w-xs truncate px-4 py-3 text-[#64748b]" title={source}>{source}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#0b2b50]">{count}</td>
                    <td className="px-4 py-3 text-[#64748b]">{audience.usageCount > 0 ? `${audience.usageCount} серий` : 'Не используется'}</td>
                    <td className="relative px-3 py-3 text-center">
                      <button
                        type="button"
                        aria-label={`Дополнительные действия: ${audience.name}`}
                        aria-expanded={menuId === audience.id}
                        onClick={(event) => {
                          event.stopPropagation()
                          setMenuId((current) => current === audience.id ? null : audience.id)
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-xl font-bold text-[#64748b] hover:bg-white hover:text-[#0b2b50]"
                      >⋯</button>
                      {menuId === audience.id ? (
                        <div className="absolute right-3 top-11 z-20 w-44 overflow-hidden rounded-md border border-[#dbe4ee] bg-white py-1 text-left text-sm shadow-lg" onClick={(event) => event.stopPropagation()}>
                          <button type="button" onClick={() => onOpen(audience.id)} className="block w-full cursor-pointer px-3 py-2 hover:bg-[#f8fafc]">Редактировать</button>
                          <button
                            type="button"
                            onClick={() => { setMenuId(null); onDelete(audience) }}
                            disabled={audience.usageCount > 0}
                            title={audience.usageCount > 0 ? `Удаление запрещено: состав используется в ${audience.usageCount} сериях` : undefined}
                            className="block w-full cursor-pointer px-3 py-2 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-[#94a3b8] disabled:hover:bg-white"
                          >Удалить</button>
                        </div>
                      ) : null}
                    </td>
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
