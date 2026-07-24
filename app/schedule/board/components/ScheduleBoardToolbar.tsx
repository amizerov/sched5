'use client'

import FullscreenButton from './FullscreenButton'
import type { ScheduleBoardPeriod } from '../types'

type Props = {
  presentation: boolean
  facultyName: string
  periods: ScheduleBoardPeriod[]
  academicYear: string
  semester: 1 | 2
  week: number | null
  loading: boolean
  unassignedCount: number
  unassignedVisible: boolean
  onAcademicYearChange: (value: string) => void
  onSemesterChange: (value: 1 | 2) => void
  onWeekChange: (value: number | null) => void
  onToggleUnassigned: () => void
}

export default function ScheduleBoardToolbar({
  presentation,
  facultyName,
  periods,
  academicYear,
  semester,
  week,
  loading,
  unassignedCount,
  unassignedVisible,
  onAcademicYearChange,
  onSemesterChange,
  onWeekChange,
  onToggleUnassigned
}: Props) {
  const years = Array.from(new Set(periods.map((period) => period.academicYear)))
  const semesters = Array.from(new Set(
    periods
      .filter((period) => period.academicYear === academicYear)
      .map((period) => period.semester)
  ))

  return (
    <div className={`flex shrink-0 flex-wrap items-center gap-2 border-b border-[#d7e0e9] bg-[#fffdf5] px-4 py-2 ${presentation ? 'text-base' : 'text-sm'}`}>
      <div className="mr-2 min-w-0">
        <h1 className="truncate text-lg font-bold text-[#0b2b50]">Шахматка расписания</h1>
        <p className="truncate text-xs text-[#64748b]">
          <span className="font-semibold text-[#2f78a8]">Фактические занятия</span>
          {' · '}
          {facultyName || 'Факультет не выбран'}
          {' · по составам слушателей'}
        </p>
      </div>

      <label className="flex items-center gap-1.5 font-medium text-[#334155]">
        Год
        <select
          value={academicYear}
          disabled={loading || !years.length}
          onChange={(event) => onAcademicYearChange(event.target.value)}
          className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm"
        >
          {years.map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>

      <label className="flex items-center gap-1.5 font-medium text-[#334155]">
        Семестр
        <select
          value={semester}
          disabled={loading || !semesters.length}
          onChange={(event) => onSemesterChange(Number(event.target.value) === 2 ? 2 : 1)}
          className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm"
        >
          {(semesters.length ? semesters : [1, 2]).map((value) => (
            <option key={value} value={value}>{value === 1 ? 'Осенний' : 'Весенний'}</option>
          ))}
        </select>
      </label>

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
        <select value="audiences" disabled className="h-9 rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-2 text-sm text-[#334155]">
          <option value="audiences">По составам</option>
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
