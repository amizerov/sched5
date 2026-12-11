'use client'

import type { ScheduleBoardBellSchema, ScheduleBoardView } from '../types'
import type { ScheduleBoardContextFilter } from '../types'
import type { ScheduleBoardContextOptions } from '@/lib/schedule-board-context'
import { SCHEDULE_BOARD_WEEK_COUNT } from '@/lib/schedule-board-display'
import FullscreenButton from './FullscreenButton'

type Props = {
  presentation: boolean
  timetableName: string
  view: ScheduleBoardView
  week: number | null
  bellSchemas: ScheduleBoardBellSchema[]
  bellSchemaId: number | null
  loading: boolean
  contextFilter: ScheduleBoardContextFilter
  contextOptions: ScheduleBoardContextOptions
  onViewChange: (value: ScheduleBoardView) => void
  onWeekChange: (value: number | null) => void
  onBellSchemaChange: (value: number) => void
  onEducationLevelChange: (value: number | null) => void
  onEducationFormChange: (value: number | null) => void
  onCourseChange: (value: number | null) => void
  onEducPlanChange: (value: number | null) => void
}

export default function ScheduleBoardToolbar({
  presentation,
  timetableName,
  view,
  week,
  bellSchemas,
  bellSchemaId,
  loading,
  contextFilter,
  contextOptions,
  onViewChange,
  onWeekChange,
  onBellSchemaChange,
  onEducationLevelChange,
  onEducationFormChange,
  onCourseChange,
  onEducPlanChange,
}: Props) {
  const unassignedCount = 0
  const unassignedVisible = false
  const onToggleUnassigned = () => undefined

  return (
    <div className={`shrink-0 border-b border-[#d7e0e9] bg-[#fffdf5] px-4 py-2 ${presentation ? 'text-base' : 'text-sm'}`}>
      <div className="flex min-w-0 flex-wrap items-end gap-2">
      {presentation && timetableName ? (
        <div className="mr-3 min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#2f78a8]">Рабочее расписание</div>
          <div className="max-w-[680px] truncate text-sm font-bold uppercase text-[#0b2b50]">
            {timetableName}
          </div>
        </div>
      ) : null}

      <ContextSelect label="Уровень" value={contextFilter.educationLevelId} allLabel="Все уровни" options={contextOptions.educationLevels} loading={loading} onChange={onEducationLevelChange} />
      <ContextSelect label="Форма" value={contextFilter.educationFormId} allLabel="Все формы" options={contextOptions.educationForms} loading={loading} onChange={onEducationFormChange} />
      <ContextSelect label="Курс" value={contextFilter.courseNo} allLabel="Все курсы" options={contextOptions.courses} loading={loading} onChange={onCourseChange} />
      <ContextSelect label="Учебный план" value={contextFilter.educPlanId} allLabel="Все планы" options={contextOptions.educPlans} loading={loading} onChange={onEducPlanChange} wide />

      <div className="basis-full xl:hidden" />

      <label className="flex min-w-0 flex-col gap-0.5 text-[11px] font-medium text-[#64748b]">
        <span>Неделя</span>
        <select
          value={week ?? ''}
          disabled={loading}
          onChange={(event) => onWeekChange(event.target.value ? Number(event.target.value) : null)}
          className="h-9 min-w-[150px] rounded-md border border-[#cbd5e1] bg-white px-2 text-sm"
        >
          <option value="">Все регулярные</option>
          {Array.from({ length: SCHEDULE_BOARD_WEEK_COUNT }, (_, index) => index + 1).map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
      </label>

      <label className="flex min-w-0 flex-col gap-0.5 text-[11px] font-medium text-[#64748b]">
        <span>Схема звонков</span>
        <select
          value={bellSchemaId ?? ''}
          disabled={loading || bellSchemas.length === 0}
          onChange={(event) => onBellSchemaChange(Number(event.target.value))}
          className="h-9 min-w-[150px] max-w-[220px] rounded-md border border-[#cbd5e1] bg-white px-2 text-sm"
        >
          {bellSchemas.map((schema) => (
            <option key={schema.id} value={schema.id}>{schema.name}</option>
          ))}
        </select>
      </label>

      <label className="flex min-w-0 flex-col gap-0.5 text-[11px] font-medium text-[#64748b]">
        <span>Вид</span>
        <select
          value={view}
          disabled={loading}
          onChange={(event) => onViewChange(event.target.value as ScheduleBoardView)}
          className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#334155]"
        >
          <option value="audiences">По учебным группам</option>
          <option value="rooms">По аудиториям</option>
          <option value="teachers">По преподавателям</option>
        </select>
      </label>

      <div className="ml-auto flex items-center gap-2">
        {false && !presentation ? (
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
    </div>
  )
}

function ContextSelect({
  label,
  value,
  allLabel,
  options,
  loading,
  onChange,
  wide = false
}: {
  label: string
  value: number | null
  allLabel: string
  options: Array<{ id: number; name: string }>
  loading: boolean
  onChange: (value: number | null) => void
  wide?: boolean
}) {
  return (
    <label className="flex min-w-0 flex-col gap-0.5 text-[11px] font-medium text-[#64748b]">
      <span>{label}</span>
      <select
        value={value ?? ''}
        title={options.find((option) => option.id === value)?.name ?? allLabel}
        disabled={loading}
        onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
        className={`h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#334155] ${wide ? 'w-[min(340px,28vw)] min-w-[220px]' : 'min-w-[145px]'}`}
      >
        <option value="">{allLabel}</option>
        {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>
  )
}
