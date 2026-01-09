'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { OperationMessageCloud } from '@/components/InfoCloud'
import type { EducPlanListRow, Semestr, TimetableDetails, TimetableStatus } from '../actions'
import { deleteTimetable, listEducPlansForTimetable, updateTimetable } from '../actions'

function parseAcademicYearStart(academicYear: string): number | null {
  const m = String(academicYear || '').trim().match(/^(\d{4})\s*-/)
  if (!m) return null
  const y = Number(m[1])
  return Number.isFinite(y) ? y : null
}

function toAcademicYearString(yearStart: number): string {
  const y = Number(yearStart)
  if (!Number.isFinite(y) || y < 1900) return ''
  return `${y}-${y + 1}`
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

function formatStandardShort(standartName: string | null, generation: number | null): string {
  const s = String(standartName ?? '').trim()
  const gen = generation == null ? null : Number(generation)

  if (!s) return '—'

  const short = s
    .replace(/образовательный стандарт Московского университета/gi, 'ОС МГУ')
    .replace(
      /федеральный государственный образовательный стандарт высшего профессионального образования/gi,
      'ФГОСВПО'
    )

  return gen ? `${short} (${gen} пок)` : short
}

type FormState = {
  name: string
  description: string
  educPlanId: number | null
  yearStart: number
  semestr: Semestr
  startDate: string
  endDate: string
  status: TimetableStatus
}

const SEMESTR_OPTIONS: Array<{ value: Semestr; label: string }> = [
  { value: 1, label: 'Первый (осенний)' },
  { value: 2, label: 'Второй (весенний)' }
]

export default function TimetableEditorClient(props: {
  timetable: TimetableDetails
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [message, setMessage] = useState<string>('')
  const [plans, setPlans] = useState<EducPlanListRow[]>([])
  const [facetPlans, setFacetPlans] = useState<EducPlanListRow[]>([])
  const [isPlansLoading, setIsPlansLoading] = useState(false)
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false)
  const [descriptionDraft, setDescriptionDraft] = useState('')
  const [kurs, setKurs] = useState<number>(1)
  const [fkTypeFilter, setFkTypeFilter] = useState<number>(0)
  const [fkFormEducFilter, setFkFormEducFilter] = useState<number>(0)

  const initialState = useMemo<FormState>(() => ({
    name: props.timetable.name,
    description: props.timetable.description ?? '',
    educPlanId: props.timetable.educPlanId ?? null,
    yearStart: parseAcademicYearStart(props.timetable.academicYear) ?? new Date().getFullYear(),
    semestr: props.timetable.semestr,
    startDate: props.timetable.startDate,
    endDate: props.timetable.endDate,
    status: props.timetable.status
  }), [props.timetable])

  const [form, setForm] = useState<FormState>(initialState)

  const academicYearStart = useMemo(() => form.yearStart, [form.yearStart])
  const semestr = useMemo(() => form.semestr, [form.semestr])
  const nFirm = props.timetable.nFirm ?? null

  const numTerm = useMemo(() => {
    const k = Number(kurs)
    if (!Number.isFinite(k) || k < 1) return NaN
    return (k - 1) * 2 + semestr
  }, [kurs, semestr])

  const typeOptions = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of facetPlans) {
      if (p.typeId == null) continue
      const id = Number(p.typeId)
      if (!Number.isFinite(id) || id <= 0) continue
      if (map.has(id)) continue
      const label = (p.typeName ?? p.typeShortName ?? '').trim() || `Тип ${id}`
      map.set(id, label)
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
  }, [facetPlans])

  const formOptions = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of facetPlans) {
      if (p.formId == null) continue
      const id = Number(p.formId)
      if (!Number.isFinite(id) || id <= 0) continue
      if (map.has(id)) continue
      const label = (p.formName ?? p.formShortName ?? '').trim() || `Форма ${id}`
      map.set(id, label)
    }
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
  }, [facetPlans])

  useEffect(() => {
    if (!nFirm || !Number.isFinite(academicYearStart) || academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
      setFacetPlans([])
      return
    }

    // Отдельно подгружаем список без фильтров — только чтобы собрать варианты для фильтров.
    listEducPlansForTimetable({
      nFirm,
      yearStudy: academicYearStart,
      numTerm,
      fkType: 0,
      fkFormEduc: 0
    })
      .then((items) => setFacetPlans(items || []))
      .catch(() => setFacetPlans([]))
  }, [nFirm, academicYearStart, numTerm])

  useEffect(() => {
    if (!nFirm || !Number.isFinite(academicYearStart) || academicYearStart <= 1900 || !Number.isFinite(numTerm)) {
      setPlans([])
      return
    }

    setIsPlansLoading(true)
    listEducPlansForTimetable({
      nFirm,
      yearStudy: academicYearStart,
      numTerm,
      fkType: fkTypeFilter,
      fkFormEduc: fkFormEducFilter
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
      }, [nFirm, academicYearStart, numTerm, fkTypeFilter, fkFormEducFilter])

  useEffect(() => {
    if (!isDescriptionOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsDescriptionOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isDescriptionOpen])

  const openDescription = () => {
    setDescriptionDraft(form.description || '')
    setIsDescriptionOpen(true)
  }

  const applyDescription = () => {
    setForm((s) => ({ ...s, description: descriptionDraft }))
    setIsDescriptionOpen(false)
  }

  const goToSeriesList = (planId?: number) => {
    const qs = planId ? `?timetableId=${props.timetable.id}&educPlanId=${planId}` : `?timetableId=${props.timetable.id}`
    router.push(`/schedule/series${qs}`)
  }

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
        academicYear: toAcademicYearString(form.yearStart),
        semestr: form.semestr,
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
          <div className="mt-1 text-base font-semibold text-gray-800">
            {props.timetable.facultyName ?? '—'}
          </div>
          <div className="mt-2 text-sm text-gray-600">
            ID: {props.timetable.id} • Факультет (msu_sched.facultet_id): {props.timetable.facultetId}
          </div>
          <div className="mt-1 text-xs text-gray-500">
            Создано: {props.timetable.createdAt ? new Date(props.timetable.createdAt).toLocaleString('ru-RU') : '—'}
            {' • '}
            Обновлено: {props.timetable.updatedAt ? new Date(props.timetable.updatedAt).toLocaleString('ru-RU') : '—'}
          </div>
        </div>

        <div className="flex flex-col items-end gap-3">
          <div className="flex gap-2">
            <button
              onClick={remove}
              disabled={isPending}
              className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors disabled:opacity-50"
            >
              Удалить
            </button>
            <button
              onClick={save}
              disabled={isPending || !isDirty}
              className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {isPending ? 'Сохранение…' : 'Сохранить'}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label className="block text-xs font-medium text-gray-600">Статус</label>
            <select
              className="px-3 py-2 border rounded-md bg-white min-w-[160px]"
              value={form.status}
              onChange={(e) => setForm((s) => ({ ...s, status: e.target.value as TimetableStatus }))}
            >
              <option value="draft">{statusLabel('draft')}</option>
              <option value="active">{statusLabel('active')}</option>
              <option value="archived">{statusLabel('archived')}</option>
            </select>
          </div>
        </div>
      </div>

      <OperationMessageCloud
        isVisible={!!message}
        message={message}
        onClose={() => setMessage('')}
        autoClose
        autoCloseDelay={15000}
      />

      <div className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="md:col-span-3">
          <label className="block text-xs font-medium text-gray-600 mb-1">Название</label>
          <input
            className="w-full px-3 py-2 border rounded-md"
            value={form.name}
            onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
          />
        </div>

        <div className="md:col-span-1 flex items-end">
          <button
            type="button"
            onClick={openDescription}
            className="w-full px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
          >
            Описание
          </button>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
          <input
            type="number"
            className="w-full px-3 py-2 border rounded-md"
            min={1950}
            max={2100}
            step={1}
            value={form.yearStart}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10)
              setForm((s) => ({ ...s, yearStart: Number.isFinite(v) ? v : s.yearStart }))
            }}
          />
          <div className="mt-1 text-xs text-gray-500">{toAcademicYearString(form.yearStart) || '—'}</div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
          <select
            className="w-full px-3 py-2 border rounded-md bg-white"
            value={String(form.semestr)}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10)
              setForm((s) => ({ ...s, semestr: v === 1 ? 1 : 2 }))
            }}
          >
            {SEMESTR_OPTIONS.map((opt) => (
              <option key={opt.value} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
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
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-gray-900">Учебные планы</h2>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="text-sm text-gray-700">Курс:</div>
              <input
                type="number"
                className="w-[80px] px-3 py-2 border rounded-md"
                min={1}
                max={6}
                step={1}
                value={kurs}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10)
                  setKurs(Number.isFinite(v) ? Math.min(6, Math.max(1, v)) : 1)
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="text-sm text-gray-700">Тип обучения:</div>
              <select
                className="px-3 py-2 border rounded-md bg-white min-w-[220px]"
                value={String(fkTypeFilter)}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10)
                  setFkTypeFilter(Number.isFinite(v) ? v : 0)
                }}
              >
                <option value="0">Все</option>
                {typeOptions.map((opt) => (
                  <option key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <div className="text-sm text-gray-700">Форма обучения:</div>
              <select
                className="px-3 py-2 border rounded-md bg-white min-w-[240px]"
                value={String(fkFormEducFilter)}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10)
                  setFkFormEducFilter(Number.isFinite(v) ? v : 0)
                }}
              >
                <option value="0">Все</option>
                {formOptions.map((opt) => (
                  <option key={opt.value} value={String(opt.value)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-3 overflow-x-auto bg-white rounded-lg border border-gray-200">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Тип</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Форма</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Стандарт</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Студенты</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {isPlansLoading ? (
                <tr>
                  <td className="px-4 py-6 text-sm text-gray-600" colSpan={5}>
                    Загрузка…
                  </td>
                </tr>
              ) : plans.length === 0 ? (
                <tr>
                  <td className="px-4 py-4 text-sm text-gray-600" colSpan={5}>
                    {nFirm && academicYearStart ? 'Нет учебных планов для выбранного периода.' : 'Выберите корректный учебный год.'}
                  </td>
                </tr>
              ) : (
                plans.map((p) => {
                  const isSelected = form.educPlanId != null && p.id === form.educPlanId
                  return (
                    <tr
                      key={p.id}
                      className={isSelected ? 'bg-blue-50 cursor-pointer' : 'hover:bg-gray-50 cursor-pointer'}
                      onClick={() => goToSeriesList(p.id)}
                      title="Открыть список серий"
                    >
                      <td className="px-4 py-3">
                        <div className="text-sm font-medium text-gray-900">{p.name}</div>
                        <div className="text-xs text-gray-500">ID: {p.id}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-gray-700">{p.typeName ?? '—'}</div>
                        <div className="text-xs text-gray-500">{p.typeShortName ?? ''}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-gray-700">{p.formName ?? '—'}</div>
                        <div className="text-xs text-gray-500">{p.formShortName ?? ''}</div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {formatStandardShort(p.standartName, p.standartGeneration)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">{p.activeStudentsCnt ?? 0}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isDescriptionOpen ? (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center p-4 z-50"
          onClick={() => setIsDescriptionOpen(false)}
        >
          <div
            className="bg-white rounded-lg shadow-md w-full max-w-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="text-sm font-semibold text-gray-900">Описание расписания</div>
              <button
                type="button"
                onClick={() => setIsDescriptionOpen(false)}
                className="px-3 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
              >
                Закрыть
              </button>
            </div>

            <div className="p-5">
              <textarea
                className="w-full px-3 py-2 border rounded-md min-h-[160px]"
                value={descriptionDraft}
                onChange={(e) => setDescriptionDraft(e.target.value)}
              />

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDescriptionOpen(false)}
                  className="px-4 py-2 bg-gray-100 text-gray-800 font-medium rounded-md hover:bg-gray-200 transition-colors"
                >
                  Отмена
                </button>
                <button
                  type="button"
                  onClick={applyDescription}
                  className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
                >
                  Готово
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
