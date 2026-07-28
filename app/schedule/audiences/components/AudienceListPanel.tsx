'use client'

import type { AudienceSummary, AudienceType } from '@/lib/audienceTypes'

const typeOptions: Array<{ value: AudienceType | 'all'; label: string }> = [
  { value: 'all', label: 'Все типы' },
  { value: 'group', label: 'Учебная группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Индивидуальный состав' }
]

function typeLabel(type: AudienceType): string {
  return typeOptions.find((item) => item.value === type)?.label ?? type
}

function countLabel(audience: AudienceSummary): string {
  const value = audience.actualMemberCount && audience.actualMemberCount > 0
    ? audience.actualMemberCount
    : audience.effectiveMemberCount ?? audience.memberCount ?? audience.expectedCount ?? 0
  return `${value} чел.`
}

function sourceGroupsLabel(audience: AudienceSummary): string {
  if (!audience.groups.length) return 'без исходных групп'
  return audience.groups.map((group) => group.groupName).join(', ')
}

type AudienceListPanelProps = {
  items: AudienceSummary[]
  loading: boolean
  query: string
  filterType: AudienceType | 'all'
  selectedId: number | null
  onQueryChange: (value: string) => void
  onFilterTypeChange: (value: AudienceType | 'all') => void
  onOpen: (id: number) => void
}

export default function AudienceListPanel({
  items,
  loading,
  query,
  filterType,
  selectedId,
  onQueryChange,
  onFilterTypeChange,
  onOpen
}: AudienceListPanelProps) {
  return (
    <section className="overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-sm">
      <div className="space-y-3 border-b border-[#e2e8f0] bg-[#f8fafc] p-4">
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Поиск по названию"
          className="w-full rounded-md border border-[#cbd5e1] px-3 py-2 text-sm outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25"
        />

        <select
          value={filterType}
          onChange={(event) => onFilterTypeChange(event.target.value as AudienceType | 'all')}
          className="w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm"
        >
          {typeOptions.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div className="max-h-[680px] overflow-y-auto">
        {loading ? <div className="p-8 text-center text-sm text-[#64748b]">Загрузка...</div> : null}
        {!loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748b]">Составы пока не созданы</div>
        ) : null}

        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onOpen(item.id)}
            className={`block w-full cursor-pointer border-b border-[#e2e8f0] px-5 py-4 text-left hover:bg-[#f8fbff] ${
              selectedId === item.id ? 'bg-[#eaf3fb]' : ''
            }`}
          >
            <div className="font-semibold">{item.name}</div>
            <div className="mt-1 text-sm text-[#64748b]">
              {typeLabel(item.type)} • {countLabel(item)}
            </div>
            <div className="mt-1 truncate text-xs text-[#64748b]">{sourceGroupsLabel(item)}</div>
            {!item.isActive ? (
              <span className="mt-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                неактивен
              </span>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  )
}
