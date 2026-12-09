'use client'

import Link from 'next/link'
import { useSeriesContext } from '@/app/schedule/SeriesContext'

export default function ScheduleBoardHeader() {
  const { state } = useSeriesContext()

  return (
    <div className="flex min-w-0 items-center gap-5">
      <h1 className="shrink-0 text-lg font-bold leading-6 text-[#0b2b50] sm:text-xl">
        Схема расписания
      </h1>
      <Link
        href="/schedule/timetable"
        className="app-focus-ring group min-w-0 rounded-sm"
        title="Перейти к списку расписаний"
      >
        <span className="block text-[10px] font-semibold uppercase leading-3 tracking-[0.08em] text-[#2f78a8]">
          Рабочее расписание
        </span>
        <span className="block max-w-[720px] truncate text-sm font-bold uppercase leading-5 text-[#0b2b50] group-hover:text-[#2f78a8] group-hover:underline group-hover:underline-offset-2">
          {state.timetableName || 'Не назначено — выбрать расписание'}
        </span>
      </Link>
    </div>
  )
}
