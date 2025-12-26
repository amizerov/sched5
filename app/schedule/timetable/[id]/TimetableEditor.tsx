'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { PeriodType, StudyPlanOption, TimetableDetails, TimetableSeriesRow, TimetableStatus } from '../actions'
import { deleteTimetable, listActiveStudyPlans, updateTimetable } from '../actions'

function parseAcademicYearStart(academicYear: string): number | null {
  const m = String(academicYear || '').trim().match(/^(\d{4})\s*-/)
  if (!m) return null
  const y = Number(m[1])
  return Number.isFinite(y) ? y : null
}

function semesterFromPeriodName(periodName: string): 1 | 2 {
  const p = String(periodName || '').toLowerCase()
  if (p.includes('осен')) return 1
  return 2
}

function statusLabel(status: TimetableStatus): string {
  switch (status) {
    case 'draft':
      return 'draft'
    case 'active':
      return 'active'
    case 'archived':
      return 'archived'
  }
}

function classTypeLabel(classTypeId: number | null): string {
  switch (classTypeId) {
    case 1:
      return 'Лекция'
    case 2:
      return 'Семинар'
    case 3:
      return 'Лабораторная работа'
    case 4:
      return 'Практикум'
    case 5:
      return 'Зачет'
    case 6:
      return 'Экзамен'
    default:
      return '—'
  }
}

type FormState = {
  name: string
  description: string
  educPlanId: number | null
  academicYear: string
  periodType: PeriodType
  periodName: string
  startDate: string
  endDate: string
  status: TimetableStatus
}

const PERIOD_OPTIONS = ['Осенний', 'Весенний'] as const

export default function TimetableEditorClient(props: {
  timetable: TimetableDetails
  series: TimetableSeriesRow[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')
  const [plans, setPlans] = useState<StudyPlanOption[]>([])
  const [isPlansLoading, setIsPlansLoading] = useState(false)

  const initialState = useMemo<FormState>(() => ({
    name: props.timetable.name,
    description: props.timetable.description ?? '',
    educPlanId: props.timetable.educPlanId ?? null,
    academicYear: props.timetable.academicYear,
    periodType: props.timetable.periodType,
    periodName: props.timetable.periodName,
    startDate: props.timetable.startDate,
    endDate: props.timetable.endDate,
    status: props.timetable.status
  }), [props.timetable])

  const [form, setForm] = useState<FormState>(initialState)

  const academicYearStart = useMemo(() => parseAcademicYearStart(form.academicYear), [form.academicYear])
  const semester = useMemo(() => semesterFromPeriodName(form.periodName), [form.periodName])
  const nFirm = props.timetable.nFirm ?? null

  useEffect(() => {
    if (!nFirm || !academicYearStart) {
      setPlans([])
      return
    }

    setIsPlansLoading(true)
    listActiveStudyPlans({
      nFirm,
      yearStudy: academicYearStart,
      semester,
      fkType: 1
    })
      .then((items) => {
        const list = items || []
        setPlans(list)
      })
      .catch((e) => {
        console.error('Failed to load study plans', e)
        setPlans([])
      })
      .finally(() => setIsPlansLoading(false))
  }, [nFirm, academicYearStart, semester])

  const isDirty = useMemo(() => {
    return JSON.stringify(form) !== JSON.stringify(initialState)
  }, [form, initialState])

  const save = () => {
    setMessage('')
    startTransition(async () => {
      const res = await updateTimetable(props.timetable.id, {
        name: form.name,
        description: form.description,
        educPlanId: form.educPlanId,
        academicYear: form.academicYear,
        periodType: form.periodType,
        periodName: form.periodName,
        startDate: form.startDate,
        endDate: form.endDate,
        status: form.status
      })

      if (!res.success) {
        setMessage(res.message || 'Ошибка сохранения')
        return
      }

      setMessage(res.message)
      router.refresh()
    })
  }

  const remove = () => {
    if (!window.confirm('Удалить расписание? Это действие нельзя отменить.')) return
    setMessage('')
    startTransition(async () => {
      const res = await deleteTimetable(props.timetable.id)
      if (!res.success) {
        setMessage(res.message || 'Ошибка удаления')
        return
      }
      router.push('/schedule/timetable')
    })
  }

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Редактор расписания</h1>
          <div className="mt-2 text-sm text-gray-600">
            ID: {props.timetable.id} • Факультет (msu_sched.facultet_id): {props.timetable.facultetId}
          </div>
          <div className="mt-1 text-xs text-gray-500">
            Создано: {props.timetable.createdAt ? new Date(props.timetable.createdAt).toLocaleString('ru-RU') : '—'}
            {' • '}
            Обновлено: {props.timetable.updatedAt ? new Date(props.timetable.updatedAt).toLocaleString('ru-RU') : '—'}
          </div>
        </div>

        <div className="flex gap-2">
          <button
            onClick={remove}
            disabled={isPending}
            className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            Удалить
          </button>
          <button
            onClick={() => setForm(initialState)}
            disabled={isPending || !isDirty}
            className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            Сбросить
          </button>
          <button
            onClick={save}
            disabled={isPending || !isDirty}
            className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            {isPending ? 'Сохранение…' : 'Сохранить'}
          </button>
        </div>
      </div>

      {message ? (
        <div className="mt-4 text-sm">
          <div className="px-3 py-2 rounded-md bg-gray-50 text-gray-800 border border-gray-200">{message}</div>
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Название</label>
          <input
            className="w-full px-3 py-2 border rounded-md"
            value={form.name}
            onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Учебный год (YYYY-YYYY)</label>
          <input
            className="w-full px-3 py-2 border rounded-md"
            placeholder="2025-2026"
            value={form.academicYear}
            onChange={(e) => setForm((s) => ({ ...s, academicYear: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Тип периода</label>
          <select
            className="w-full px-3 py-2 border rounded-md bg-white"
            value={form.periodType}
            onChange={(e) => setForm((s) => ({ ...s, periodType: e.target.value as PeriodType }))}
          >
            <option value="semester">semester</option>
            <option value="trimester">trimester</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Период</label>
          <select
            className="w-full px-3 py-2 border rounded-md bg-white"
            value={form.periodName}
            onChange={(e) => setForm((s) => ({ ...s, periodName: e.target.value }))}
          >
            {!PERIOD_OPTIONS.includes(form.periodName as any) && form.periodName ? (
              <option value={form.periodName}>{form.periodName}</option>
            ) : null}
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Учебный план</label>
          <select
            className="w-full px-3 py-2 border rounded-md bg-white"
            value={form.educPlanId ?? ''}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10)
              setForm((s) => ({ ...s, educPlanId: Number.isFinite(v) ? v : null }))
            }}
            disabled={isPlansLoading || !academicYearStart || !nFirm}
          >
            {form.educPlanId != null && !plans.some((p) => p.id === form.educPlanId) ? (
              <option value={String(form.educPlanId)}>Текущий ID: {form.educPlanId}</option>
            ) : null}
            <option value="">—</option>
            {plans.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="mt-1 text-xs text-gray-500">
            {nFirm ? `NFirm: ${nFirm}` : 'NFirm не определён'}
            {' • '}
            {academicYearStart ? `Год: ${academicYearStart}` : 'Некорректный учебный год'}
            {' • '}
            Семестр: {semester}
            {isPlansLoading ? ' • загрузка…' : ''}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Дата начала</label>
          <input
            type="date"
            className="w-full px-3 py-2 border rounded-md"
            value={form.startDate}
            onChange={(e) => setForm((s) => ({ ...s, startDate: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Дата окончания</label>
          <input
            type="date"
            className="w-full px-3 py-2 border rounded-md"
            value={form.endDate}
            onChange={(e) => setForm((s) => ({ ...s, endDate: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Статус</label>
          <select
            className="w-full px-3 py-2 border rounded-md bg-white"
            value={form.status}
            onChange={(e) => setForm((s) => ({ ...s, status: e.target.value as TimetableStatus }))}
          >
            <option value="draft">{statusLabel('draft')}</option>
            <option value="active">{statusLabel('active')}</option>
            <option value="archived">{statusLabel('archived')}</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Описание</label>
          <textarea
            className="w-full px-3 py-2 border rounded-md min-h-[90px]"
            value={form.description}
            onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
          />
        </div>
      </div>

      <div className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-gray-900">Серии занятий</h2>
          <Link
            href="/schedule/series"
            className="px-3 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
          >
            Открыть список серий
          </Link>
        </div>

        {props.series.length === 0 ? (
          <div className="mt-3 text-sm text-gray-600">Для этого расписания пока нет серий.</div>
        ) : (
          <div className="mt-3 overflow-x-auto bg-white rounded-lg border border-gray-200">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Тип</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Часы</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Занятий</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Создано</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {props.series.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/schedule/series/${s.id}`}
                        className="text-sm font-medium text-gray-900 hover:underline"
                      >
                        {s.name}
                      </Link>
                      <div className="text-xs text-gray-500">ID: {s.id}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{classTypeLabel(s.classTypeId)}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{s.hoursLoad ?? '—'}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{s.lessonsCount ?? 0}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {s.createdAt ? new Date(s.createdAt).toLocaleDateString('ru-RU') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
