'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'
import { useSeriesContext } from '../../SeriesContext'
import {
  getEducPlanSummary,
  getSelectedSubPlanSummary,
  getSeriesList,
  getTimetablesByFaculty,
  type TimetableListItem
} from '../actions'

interface SeriesSummary {
  id: string
  subject: string
  teacherName: string
  year: string
  semester: string
  lessonType: string
  planHours: number | null
  actualPlannedHours: number | null
  createdAt: string
  lessonsCount: number
}

function formatHours(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function getPlanHoursClasses(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) {
    return 'bg-gray-100 text-gray-500'
  }

  return 'bg-slate-100 text-slate-700'
}

function getActualHoursClasses(plan: number | null | undefined, actual: number | null | undefined): string {
  if (actual == null || !Number.isFinite(actual)) {
    return 'bg-gray-100 text-gray-500'
  }

  if (plan == null || !Number.isFinite(plan)) {
    return 'bg-blue-100 text-blue-700'
  }

  if (actual === plan) {
    return 'bg-emerald-100 text-emerald-700'
  }

  if (actual < plan) {
    return 'bg-amber-100 text-amber-700'
  }

  return 'bg-rose-100 text-rose-700'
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

function stripLessonTypeFromSeriesName(name: string, classTypeId: number | null): string {
  const rawName = String(name ?? '').trim()
  if (!rawName) return '—'

  const lessonType = classTypeLabel(classTypeId)
  if (lessonType === '—') return rawName

  const suffix = ` - ${lessonType}`
  return rawName.endsWith(suffix) ? rawName.slice(0, -suffix.length).trim() || rawName : rawName
}

function formatAcademicYear(value: string | null | undefined): string {
  const raw = String(value ?? '').trim()
  if (!raw) return '—'
  const start = Number.parseInt(raw, 10)
  if (!Number.isFinite(start) || start < 1900) return raw
  return `${start}-${start + 1}`
}

function formatRuDate(value: string | null | undefined): string {
  const raw = String(value ?? '').trim()
  if (!raw) return '—'

  // Expect ISO date (YYYY-MM-DD) from DB.
  const d = new Date(raw.length === 10 ? `${raw}T00:00:00` : raw)
  if (Number.isNaN(d.getTime())) return raw
  return d.toLocaleDateString('ru-RU')
}

function formatDateRange(start: string, end: string): string {
  if (start === '—' && end === '—') return '—'
  if (start === '—') return `до ${end}`
  if (end === '—') return `с ${start}`
  return `${start} — ${end}`
}

function formatSemester(value: unknown): string {
  const raw = String(value ?? '').trim().toLowerCase()
  if (!raw) return '—'
  if (raw === '1' || raw.includes('осен')) return 'Осенний'
  if (raw === '2' || raw.includes('весен')) return 'Весенний'
  return raw
}

function formatOptionalName(value: unknown): string {
  const s = typeof value === 'string' ? value.trim() : ''
  return s || '—'
}

function getKursStorageKey(timetableId: number): string {
  return `sched5.timetable.${timetableId}.kurs.v1`
}

export default function SeriesList() {
  const router = useRouter()
  const { state: seriesCtx, setState: setSeriesCtx } = useSeriesContext()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [series, setSeries] = useState<SeriesSummary[]>([])
  const [isSeriesLoading, setIsSeriesLoading] = useState(false)

  const [timetables, setTimetables] = useState<TimetableListItem[]>([])
  const [selectedTimetableId, setSelectedTimetableId] = useState<number | null>(null)
  const [isTimetablesLoading, setIsTimetablesLoading] = useState(false)

  const [educPlanName, setEducPlanName] = useState<string | null>(null)
  const [isEducPlanLoading, setIsEducPlanLoading] = useState(false)
  const [subPlanStudentCount, setSubPlanStudentCount] = useState<number | null>(null)

  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (!selectedFaculty) return

    setIsTimetablesLoading(true)
    getTimetablesByFaculty(selectedFaculty.id)
      .then((items) => {
        const list = items || []
        setTimetables(list)

        const preferred = seriesCtx.timetableId
        if (preferred && list.some((t) => t.id === preferred)) {
          setSelectedTimetableId(preferred)
        } else {
          const fallback = list.length ? list[0].id : null
          setSelectedTimetableId(fallback)
          if (fallback) setSeriesCtx({ timetableId: fallback })
        }
      })
      .catch((e) => {
        console.error('Failed to load timetables', e)
        setTimetables([])
        setSelectedTimetableId(null)
      })
      .finally(() => setIsTimetablesLoading(false))
  }, [selectedFaculty, seriesCtx.timetableId, setSeriesCtx])

  useEffect(() => {
    const id = seriesCtx.educPlanId
    if (!id) {
      setEducPlanName(null)
      return
    }

    // If the name is already in context, use it.
    if (seriesCtx.educPlanName) {
      setEducPlanName(seriesCtx.educPlanName)
      return
    }

    setIsEducPlanLoading(true)
    getEducPlanSummary(id)
      .then((row) => {
        const name = row?.name ?? null
        setEducPlanName(name)
        if (name) setSeriesCtx({ educPlanName: name })
      })
      .catch((e) => {
        console.error('Failed to load educ plan summary', e)
        setEducPlanName(null)
      })
      .finally(() => setIsEducPlanLoading(false))
  }, [seriesCtx.educPlanId, seriesCtx.educPlanName, setSeriesCtx])

  useEffect(() => {
    const facultyId = selectedFaculty?.id
    if (!facultyId || !seriesCtx.educPlanId || !seriesCtx.subPlanId || !seriesCtx.academicYearStart || !seriesCtx.kurs || !seriesCtx.semestr) {
      setSubPlanStudentCount(null)
      return
    }

    let isCancelled = false

    getSelectedSubPlanSummary({
      facultyId,
      educPlanId: seriesCtx.educPlanId,
      subPlanId: seriesCtx.subPlanId,
      academicYearStart: seriesCtx.academicYearStart,
      kurs: seriesCtx.kurs,
      semestr: seriesCtx.semestr,
      formEducId: seriesCtx.formEducId,
      typeBusinessId: seriesCtx.typeBusinessId
    })
      .then((summary) => {
        if (!isCancelled) {
          setSubPlanStudentCount(summary?.studentCount ?? null)
        }
      })
      .catch((error) => {
        console.error('Failed to load subplan student count', error)
        if (!isCancelled) {
          setSubPlanStudentCount(null)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [
    selectedFaculty?.id,
    seriesCtx.educPlanId,
    seriesCtx.subPlanId,
    seriesCtx.academicYearStart,
    seriesCtx.kurs,
    seriesCtx.semestr,
    seriesCtx.formEducId,
    seriesCtx.typeBusinessId
  ])

  useEffect(() => {
    if (!selectedFaculty) return
    if (!selectedTimetableId) {
      setSeries([])
      return
    }

    setIsSeriesLoading(true)
    getSeriesList({
      timetableId: selectedTimetableId,
      educPlanId: seriesCtx.educPlanId,
      subPlanId: seriesCtx.subPlanId,
      kurs: seriesCtx.kurs,
      typeBusinessId: seriesCtx.typeBusinessId,
      academicYearStart: seriesCtx.academicYearStart
    })
      .then((items) => {
        setSeries(
          (items || []).map((s) => ({
            id: s.id,
            subject: stripLessonTypeFromSeriesName(s.name, s.classTypeId),
            teacherName: formatOptionalName(s.teacherName),
            year: s.academicYear || '—',
            semester: formatSemester(s.periodName),
            lessonType: classTypeLabel(s.classTypeId),
            planHours: s.hoursLoad ?? null,
            actualPlannedHours: s.actualPlannedHours ?? null,
            createdAt: s.createdAt || '',
            lessonsCount: s.lessonsCount || 0
          }))
        )
      })
      .catch((e) => {
        console.error('Failed to load series list', e)
        setSeries([])
      })
      .finally(() => setIsSeriesLoading(false))
  }, [selectedFaculty, selectedTimetableId, seriesCtx.educPlanId, seriesCtx.subPlanId, seriesCtx.kurs, seriesCtx.typeBusinessId, seriesCtx.academicYearStart])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка...</p>
        </div>
      </div>
    )
  }

  if (!selectedFaculty) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center py-12">
            <div className="text-6xl mb-4">🏛️</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Факультет не выбран</h2>
            <p className="text-gray-600 mb-6">Для работы с сериями занятий необходимо сначала выбрать факультет</p>
            <Link
              href="/schedule"
              className="inline-block px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
            >
              Выбрать факультет
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const activeTimetable = selectedTimetableId
    ? timetables.find((item) => item.id === selectedTimetableId) ?? null
    : null

  const timetableTitle = isTimetablesLoading
    ? 'Загрузка расписания...'
    : activeTimetable?.name || 'Расписание не найдено'

  const staticYear = formatAcademicYear(activeTimetable?.academicYear)
  const staticSemester = formatSemester(activeTimetable?.periodName)
  const staticCourse = seriesCtx.kurs ? String(seriesCtx.kurs) : '—'
  const staticStartDate = formatRuDate(activeTimetable?.startDate)
  const staticEndDate = formatRuDate(activeTimetable?.endDate)
  const staticDates = formatDateRange(staticStartDate, staticEndDate)
  const staticTypeBusiness = formatOptionalName(seriesCtx.typeBusinessName)
  const staticFormEduc = formatOptionalName(seriesCtx.formEducName)
  const staticSubPlan = formatOptionalName(seriesCtx.subPlanName)
  const staticSubPlanLabel = subPlanStudentCount != null ? `${staticSubPlan} (${subPlanStudentCount})` : staticSubPlan

  const staticPlan = (() => {
    if (!seriesCtx.educPlanId) return '—'
    if (isEducPlanLoading) return `ID: ${seriesCtx.educPlanId} (загрузка…)`
    if (educPlanName) return `${educPlanName} (ID: ${seriesCtx.educPlanId})`
    return `ID: ${seriesCtx.educPlanId}`
  })()

  const newSeriesHref = '/schedule/series/new'

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-start mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Серии занятий</h1>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-600">
              {activeTimetable ? (
                <Link
                  href={`/schedule/timetable/${activeTimetable.id}`}
                  onClick={() => {
                    if (typeof window === 'undefined') return
                    if (!seriesCtx.kurs) return

                    try {
                      window.sessionStorage.setItem(getKursStorageKey(activeTimetable.id), String(seriesCtx.kurs))
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  className="text-gray-600 hover:text-gray-900 flex items-center"
                >
                  ← Вернуться к расписанию  {activeTimetable?.name}
                </Link>
              ) : (
                <div className="text-sm font-medium text-gray-900">{timetableTitle}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/schedule/audiences"
              className="px-6 py-3 bg-white text-gray-700 font-medium rounded-md border border-gray-300 hover:bg-gray-50 transition-colors"
            >
              Составы Audience
            </Link>
            <Link
              href={newSeriesHref}
              className="px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
            >
              Создать серию
            </Link>
          </div>
        </div>

        <div className="mb-6 rounded-lg border border-gray-200 bg-white shadow-sm">
          <div className="px-6 py-3 border-b border-gray-100 flex flex-wrap items-center gap-x-2 gap-y-1">
            <div className="text-xs uppercase tracking-wider text-gray-500">Учебный план:</div>
            <div className="text-sm font-medium text-gray-900">{staticPlan}</div>
          </div>

          {seriesCtx.subPlanId ? (
            <div className="px-6 py-3 border-b border-gray-100 flex flex-wrap items-center gap-x-2 gap-y-1 bg-gray-50/60">
              <div className="text-xs uppercase tracking-wider text-gray-500">Подплан:</div>
              <div className="text-sm font-medium text-gray-900">{staticSubPlanLabel}</div>
              <div className="text-xs text-gray-500">ID: {seriesCtx.subPlanId}</div>
            </div>
          ) : null}

          <div className="px-6 py-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-4">
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Учебный год</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticYear}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Семестр</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticSemester}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Курс</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticCourse}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Тип обучения</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticTypeBusiness}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Форма обучения</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticFormEduc}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-gray-500">Даты</div>
              <div className="mt-1 text-sm font-medium text-gray-900">{staticDates}</div>
            </div>
          </div>
        </div>

        {!seriesCtx.educPlanId ? (
          <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 px-6 py-4 text-sm text-gray-700">
            Учебный план не выбран. Это нормально для неплановых серий (например, концерты и другие мероприятия).
          </div>
        ) : null}

        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          {isTimetablesLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Загрузка расписаний...</p>
            </div>
          ) : !selectedTimetableId ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🗓️</div>
              <h3 className="text-xl font-medium text-gray-900 mb-2">Нет доступных расписаний</h3>
              <p className="text-gray-500">
                Для факультета "{selectedFaculty.name}" не найдено расписаний. Добавьте расписание, чтобы продолжить работу с сериями.
              </p>
            </div>
          ) : isSeriesLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Загрузка серий...</p>
            </div>
          ) : series.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📋</div>
              <h3 className="text-xl font-medium text-gray-900 mb-2">Нет созданных серий</h3>
              <p className="text-gray-500 mb-6">Создайте первую серию занятий для факультета "{selectedFaculty.name}"</p>
              <Link
                href={newSeriesHref}
                className="inline-block px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
              >
                Создать серию
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Предмет</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Тип</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Преподаватель</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">По УП</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ПЛАН</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Занятий</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Создано</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {series.map((item) => (
                    <tr
                      key={item.id}
                      className="group cursor-pointer border-l-4 border-l-transparent transition-colors hover:bg-blue-50 hover:border-l-blue-500 focus-within:bg-blue-50"
                      onClick={() => router.push(`/schedule/series/${item.id}`)}
                      title="Открыть редактор серии"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-medium text-gray-900 group-hover:text-blue-900">{item.subject}</div>
                          <span className="text-xs text-blue-600 opacity-0 transition-opacity group-hover:opacity-100">
                            Открыть
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">{item.lessonType}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">{item.teacherName}</td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getPlanHoursClasses(item.planHours)}`}>
                          {formatHours(item.planHours)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getActualHoursClasses(item.planHours, item.actualPlannedHours)}`}>
                          {formatHours(item.actualPlannedHours)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">{item.lessonsCount}</td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        <div className="flex items-center justify-between gap-3">
                          <span>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('ru-RU') : '—'}</span>
                          <span className="text-lg leading-none text-blue-400 transition-transform group-hover:translate-x-1 group-hover:text-blue-600">
                            ›
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
