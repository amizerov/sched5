'use client'

import type { AudienceType } from '@/lib/audienceTypes'

type RegistryStatus = 'all' | 'used' | 'unused' | 'empty'

type AudienceRegistryFiltersProps = {
  query: string
  type: AudienceType | 'all'
  status: RegistryStatus
  onQueryChange: (value: string) => void
  onTypeChange: (value: AudienceType | 'all') => void
  onStatusChange: (value: RegistryStatus) => void
}

const controlClassName = 'h-10 rounded-md border border-[#d7dee8] bg-white px-3 text-sm text-[#0b2b50] outline-none focus:border-[#3b7fb3] focus:ring-2 focus:ring-[#3b7fb3]/20'

export default function AudienceRegistryFilters({ query, type, status, onQueryChange, onTypeChange, onStatusChange }: AudienceRegistryFiltersProps) {
  return (
    <div className="mb-3 grid gap-2 rounded-lg border border-[var(--app-border)] bg-white/92 p-3 shadow-sm md:grid-cols-[minmax(260px,1fr)_190px_190px]">
      <input
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Поиск по названию"
        aria-label="Поиск по названию состава"
        className={controlClassName}
      />
      <select value={type} onChange={(event) => onTypeChange(event.target.value as AudienceType | 'all')} className={controlClassName} aria-label="Тип состава">
        <option value="all">Тип: Все</option>
        <option value="group">Тип: Учебная группа</option>
        <option value="subgroup">Тип: Подгруппа</option>
        <option value="stream">Тип: Поток</option>
        <option value="virtual">Тип: Индивидуальный</option>
      </select>
      <select value={status} onChange={(event) => onStatusChange(event.target.value as RegistryStatus)} className={controlClassName} aria-label="Статус состава">
        <option value="all">Статус: Все</option>
        <option value="used">Статус: Используемые</option>
        <option value="unused">Статус: Неиспользуемые</option>
        <option value="empty">Статус: Пустые</option>
      </select>
    </div>
  )
}
