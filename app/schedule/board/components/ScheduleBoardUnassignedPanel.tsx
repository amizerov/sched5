'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

import type { ScheduleBoardUnassignedItem } from '@/lib/schedule-board-unassigned'

function hoursLabel(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',')
}

function statusLabel(item: ScheduleBoardUnassignedItem): string {
  if (item.status === 'partial') return `Осталось ${hoursLabel(item.remainingHours)} ч`
  if (item.status === 'blocked') return 'Требует уточнения'
  return 'Не распределено'
}

export default function ScheduleBoardUnassignedPanel({
  items,
  contextAvailable,
  error,
  timetableId
}: {
  items: ScheduleBoardUnassignedItem[]
  contextAvailable: boolean
  error: string | null
  timetableId: number
}) {
  const [search, setSearch] = useState('')
  const normalizedSearch = search.trim().toLocaleLowerCase('ru')
  const visibleItems = useMemo(() => {
    if (!normalizedSearch) return items
    return items.filter((item) => (
      item.subjectName.toLocaleLowerCase('ru').includes(normalizedSearch)
      || item.lessonType.toLocaleLowerCase('ru').includes(normalizedSearch)
      || item.subPlanName.toLocaleLowerCase('ru').includes(normalizedSearch)
      || (item.audienceName ?? '').toLocaleLowerCase('ru').includes(normalizedSearch)
      || (item.teacherName ?? '').toLocaleLowerCase('ru').includes(normalizedSearch)
    ))
  }, [items, normalizedSearch])

  return (
    <aside className="flex min-h-0 w-[340px] shrink-0 flex-col border-r border-[#cbd5e1] bg-[#f8fafc]">
      <div className="border-b border-[#d7e0e9] bg-[#fffdf5] px-3 py-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0b2b50]">Нераспределённые</h2>
            <p className="mt-0.5 text-xs leading-4 text-[#64748b]">
              Нагрузки без полного покрытия фактическими занятиями
            </p>
          </div>
          <span className="rounded-full bg-[#e5eef6] px-2 py-0.5 text-xs font-semibold text-[#2f6f9f]">
            {items.length}
          </span>
        </div>
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Предмет, состав, преподаватель"
          className="mt-2 h-9 w-full rounded-md border border-[#cbd5e1] bg-white px-2.5 text-sm text-[#1e293b] outline-none placeholder:text-[#94a3b8] focus:border-[#3b82b6] focus:ring-1 focus:ring-[#3b82b6]"
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!contextAvailable ? (
          <div className="rounded-lg border border-[#d7e0e9] bg-white p-3 text-sm leading-5 text-[#64748b]">
            Выберите учебный план и курс в разделе «Плановые нагрузки». После этого здесь появится рабочий пул.
          </div>
        ) : error ? (
          <div className="rounded-lg border border-[#efb0b0] bg-[#fff6f6] p-3 text-sm leading-5 text-[#b42318]">
            Не удалось загрузить рабочий пул: {error}
          </div>
        ) : !items.length ? (
          <div className="rounded-lg border border-[#b9dbc7] bg-[#f2fbf5] p-3 text-sm leading-5 text-[#237a45]">
            Все плановые нагрузки выбранного учебного плана полностью покрыты фактическими занятиями.
          </div>
        ) : !visibleItems.length ? (
          <div className="p-4 text-center text-sm text-[#64748b]">Поиск не дал результатов.</div>
        ) : (
          <div className="space-y-2">
            {visibleItems.map((item) => (
              <article key={item.key} className="rounded-lg border border-[#d7e0e9] bg-white p-3 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 text-sm font-semibold leading-4 text-[#0b2b50]">{item.subjectName}</h3>
                    <p className="mt-1 text-xs font-medium text-[#3b7fb3]">{item.lessonType}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    item.status === 'blocked'
                      ? 'bg-[#fff0e0] text-[#9a5b00]'
                      : item.status === 'partial'
                        ? 'bg-[#e8f2fa] text-[#2f6f9f]'
                        : 'bg-[#eef2f6] text-[#475569]'
                  }`}>
                    {statusLabel(item)}
                  </span>
                </div>

                <dl className="mt-2 space-y-1 text-xs text-[#64748b]">
                  <div className="flex gap-1"><dt className="shrink-0">Подплан:</dt><dd className="truncate text-[#334155]" title={item.subPlanName}>{item.subPlanName}</dd></div>
                  <div className="flex gap-1"><dt className="shrink-0">Состав:</dt><dd className="truncate text-[#334155]" title={item.audienceName ?? ''}>{item.audienceName ?? 'не выбран'}</dd></div>
                  <div className="flex gap-1"><dt className="shrink-0">Преподаватель:</dt><dd className="truncate text-[#334155]" title={item.teacherName ?? ''}>{item.teacherName ?? 'не выбран'}</dd></div>
                </dl>

                <div className="mt-2">
                  <div className="flex items-center justify-between text-[11px] text-[#64748b]">
                    <span>Покрытие {item.coveragePercent}%</span>
                    <span>{hoursLabel(item.remainingHours)} из {hoursLabel(item.totalHours)} ч осталось</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div className="h-full rounded-full bg-[#3b82b6]" style={{ width: `${item.coveragePercent}%` }} />
                  </div>
                </div>

                {item.reason ? <p className="mt-2 text-xs leading-4 text-[#9a5b00]">{item.reason}</p> : null}

                <Link
                  href={`/schedule/timetable/${timetableId}/flows`}
                  className="mt-2 inline-flex h-8 items-center rounded-md border border-[#9ebdd5] px-2.5 text-xs font-semibold text-[#2f6f9f] hover:bg-[#eef6fb]"
                >
                  {item.canCreateSeriesNow ? 'Создать серию' : 'Открыть нагрузку'}
                </Link>
              </article>
            ))}
          </div>
        )}
      </div>
    </aside>
  )
}
