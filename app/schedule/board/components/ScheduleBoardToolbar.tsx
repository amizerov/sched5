'use client'

import type { ScheduleBoardView } from '../types'
import FullscreenButton from './FullscreenButton'

type Props = {
  presentation: boolean
  timetableName: string
  view: ScheduleBoardView
  week: number | null
  loading: boolean
  unassignedCount: number
  unassignedVisible: boolean
  onViewChange: (value: ScheduleBoardView) => void
  onWeekChange: (value: number | null) => void
  onToggleUnassigned: () => void
}

export default function ScheduleBoardToolbar({
  presentation,
  timetableName,
  view,
  week,
  loading,
  unassignedCount,
  unassignedVisible,
  onViewChange,
  onWeekChange,
  onToggleUnassigned
}: Props) {
  return (
    <div className={`flex shrink-0 flex-wrap items-center gap-2 border-b border-[#d7e0e9] bg-[#fffdf5] px-4 py-2 ${presentation ? 'text-base' : 'text-sm'}`}>
      {presentation && timetableName ? (
        <div className="mr-3 min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#2f78a8]">Рабочее расписание</div>
          <div className="max-w-[680px] truncate text-sm font-bold uppercase text-[#0b2b50]">
            {timetableName}
          </div>
        </div>
      ) : null}

      <label className="flex items-center gap-1.5 font-medium text-[#334155]">
        Неделя
        <select
          value={week ?? ''}
          disabled={loading}
          onChange={(event) => onWeekChange(event.target.value ? Number(event.target.value) : null)}
          className="h-9 min-w-[150px] rounded-md border border-[#cbd5e1] bg-white px-2 text-sm"
        >
          <option value="">Все регулярные</option>
          {Array.from({ length: 24 }, (_, index) => index + 1).map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 font-medium text-[#334155]">
        Вид
        <select
          value={view}
          disabled={loading}
          onChange={(event) => onViewChange(event.target.value as ScheduleBoardView)}
          className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#334155]"
        >
          <option value="audiences">По составам</option>
          <option value="rooms">По аудиториям</option>
          <option value="teachers">По преподавателям</option>
        </select>
      </label>

      <div className="ml-auto flex items-center gap-2">
        {!presentation ? (
          <button
            type="button"
            aria-pressed={unassignedVisible}
            onClick={onToggleUnassigned}
            className={`inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-semibold transition-colors ${
              unassignedVisible
                ? 'border-[#5793bd] bg-[#eaf4fb] text-[#245f8a]'
                : 'border-[#cbd5e1] bg-white text-[#334155] hover:bg-[#f8fafc]'
            }`}
          >
            Нераспределённые
            <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-xs">{unassignedCount}</span>
          </button>
        ) : null}
        <FullscreenButton presentation={presentation} />
      </div>
    </div>
  )
}
