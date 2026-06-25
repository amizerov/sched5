'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'
import { useSeriesContext } from '../../SeriesContext'
import {
  getEducPlanSummary,
  getPlanLoadItems,
  getSelectedSubPlanSummary,
  getSeriesList,
  getTimetablesByFaculty,
  type TimetableListItem
} from '../actions'

interface SeriesSummary {
  id: string
  subjectId: number | null
  subject: string
  teacherName: string
  year: string
  semester: string
  classTypeId: number | null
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
    return 'bg-[#3b7fb3]/12 text-[#2f6f9f]'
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

function normalizeSubjectKey(value: string): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function makePlanLoadKey(subjectId: number | null | undefined, subjectName: string, classTypeId: number | null | undefined): string {
  const typeKey = Number.isFinite(Number(classTypeId)) && Number(classTypeId) > 0 ? Number(classTypeId) : 0
  const subjectKey = Number.isFinite(Number(subjectId)) && Number(subjectId) > 0
    ? `id:${Number(subjectId)}`
    : `name:${normalizeSubjectKey(subjectName)}`

  return `${subjectKey}|type:${typeKey}`
}

function getPlanLoadTotalHours(item: PlanLoadSummary): number {
  const totalHours = Number(item.totalHours)
  if (Number.isFinite(totalHours) && totalHours > 0) return totalHours

  const hours = Number(item.hours)
  const weeksCount = Number(item.weeksCount)
  if (Number.isFinite(hours) && hours > 0 && Number.isFinite(weeksCount) && weeksCount > 0) {
    return hours * weeksCount
  }

  return Number.isFinite(hours) && hours > 0 ? hours : 0
}

function getKursStorageKey(timetableId: number): string {
  return `sched5.timetable.${timetableId}.kurs.v1`
}

interface PlanLoadSummary {
  subjectId: number
  subjectName: string
  classTypeId: number
  classTypeName: string
  hours: number
  weeksCount: number | null
  totalHours: number | null
}

function AppHeader() {
  return (
    <header className="border-b border-[#e2e8f0] bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-4">
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
            <img
              src="/images/logo/znak-NIVC-110x100.jpg"
              alt="Логотип НИВЦ МГУ"
              className="h-10 w-11 object-contain"
            />
            <span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
              АИС &quot;Расписание&quot;
            </span>
          </Link>

          <nav className="flex items-center gap-1 text-sm font-medium">
            <Link
              href="/schedule/timetable"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Главная
            </Link>
            <Link
              href="/schedule/audiences"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Группы
            </Link>
            <Link
              href="/audfond"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Аудитории
            </Link>
            <Link
              href="/educplans"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Учебные планы
            </Link>
          </nav>
        </div>
      </div>
    </header>
  )
}

function AppFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs leading-5 text-[#64748b]">
      © 2025 НИВЦ МГУ имени М.В.Ломоносова
    </footer>
  )
}

const primaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const secondaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'

export default function SeriesList() {
  const router = useRouter()
  const { state: seriesCtx, setState: setSeriesCtx } = useSeriesContext()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const [series, setSeries] = useState<SeriesSummary[]>([])
  const [isSeriesLoading, setIsSeriesLoading] = useState(false)
  const [planLoads, setPlanLoads] = useState<PlanLoadSummary[]>([])
  const [isPlanLoadsLoading, setIsPlanLoadsLoading] = useState(false)

  const [timetables, setTimetables] = useState<TimetableListItem[]>([])
  const [selectedTimetableId, setSelectedTimetableId] = useState<number | null>(null)
  const [isTimetablesLoading, setIsTimetablesLoading] = useState(false)

  const [educPlanName, setEducPlanName] = useState<string | null>(null)
  const [isEducPlanLoading, setIsEducPlanLoading] = useState(false)
  const [subPlanStudentCount, setSubPlanStudentCount] = useState<number | null>(null)
  const [subPlanNumber, setSubPlanNumber] = useState<string | null>(null)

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
      setSubPlanNumber(null)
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
          setSubPlanNumber(summary?.subPlanNumber ?? null)
        }
      })
      .catch((error) => {
        console.error('Failed to load subplan student count', error)
        if (!isCancelled) {
          setSubPlanStudentCount(null)
          setSubPlanNumber(null)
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
      formEducId: seriesCtx.formEducId,
      academicYearStart: seriesCtx.academicYearStart
    })
      .then((items) => {
        setSeries(
          (items || []).map((s) => ({
            id: s.id,
            subjectId: s.subjectId ?? null,
            subject: stripLessonTypeFromSeriesName(s.name, s.classTypeId),
            teacherName: formatOptionalName(s.teacherName),
            year: s.academicYear || '—',
            semester: formatSemester(s.periodName),
            classTypeId: s.classTypeId ?? null,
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
  }, [selectedFaculty, selectedTimetableId, seriesCtx.educPlanId, seriesCtx.subPlanId, seriesCtx.kurs, seriesCtx.typeBusinessId, seriesCtx.formEducId, seriesCtx.academicYearStart])

  useEffect(() => {
    if (
      !selectedFaculty ||
      !seriesCtx.educPlanId ||
      !seriesCtx.academicYearStart ||
      !seriesCtx.kurs ||
      !seriesCtx.semestr
    ) {
      setPlanLoads([])
      return
    }

    setIsPlanLoadsLoading(true)
    getPlanLoadItems({
      facultyId: selectedFaculty.id,
      educPlanId: seriesCtx.educPlanId,
      subPlanId: seriesCtx.subPlanId,
      academicYearStart: seriesCtx.academicYearStart,
      kurs: seriesCtx.kurs,
      semestr: seriesCtx.semestr,
      formEducId: seriesCtx.formEducId,
      typeBusinessId: seriesCtx.typeBusinessId
    })
      .then((items) => setPlanLoads(items || []))
      .catch((error) => {
        console.error('Failed to load plan loads', error)
        setPlanLoads([])
      })
      .finally(() => setIsPlanLoadsLoading(false))
  }, [
    selectedFaculty,
    seriesCtx.academicYearStart,
    seriesCtx.educPlanId,
    seriesCtx.formEducId,
    seriesCtx.kurs,
    seriesCtx.semestr,
    seriesCtx.subPlanId,
    seriesCtx.typeBusinessId
  ])

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#020817]">
        <AppHeader />
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
            <p className="text-sm text-[#64748b]">Загрузка...</p>
          </div>
        </main>
        <AppFooter />
      </div>
    )
  }

  if (!selectedFaculty) {
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#020817]">
        <AppHeader />
        <main className="mx-auto flex w-full max-w-[1120px] flex-1 items-center justify-center px-4 py-12">
          <section className="w-full max-w-[448px] rounded-lg border border-[#e2e8f0] bg-white px-6 py-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
            <div className="text-6xl mb-4">🏛️</div>
            <h2 className="mb-4 text-2xl font-bold text-black">Факультет не выбран</h2>
            <p className="mb-6 text-sm leading-5 text-[#64748b]">Для работы с сериями занятий необходимо сначала выбрать факультет</p>
            <Link
              href="/schedule"
              className={primaryButtonClassName}
            >
              Выбрать факультет
            </Link>
          </section>
        </main>
        <AppFooter />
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
  const staticSubPlanNumber = (() => {
    const fromSummary = String(subPlanNumber ?? '').trim().replace(/^№\s*/i, '').trim()
    if (fromSummary) return fromSummary

    const fromName = String(seriesCtx.subPlanName ?? '').match(/№\s*([^\s]+)/i)?.[1]?.trim()
    return fromName || null
  })()
  const staticStudents = subPlanStudentCount != null ? String(subPlanStudentCount) : '—'

  const staticPlan = (() => {
    if (!seriesCtx.educPlanId) return '—'
    if (isEducPlanLoading) return `ID: ${seriesCtx.educPlanId} (загрузка…)`
    if (educPlanName) return `${educPlanName} (ID: ${seriesCtx.educPlanId})`
    return `ID: ${seriesCtx.educPlanId}`
  })()

  const seriesActualByPlanKey = series.reduce((map, item) => {
    const key = makePlanLoadKey(item.subjectId, item.subject, item.classTypeId)
    const current = map.get(key) ?? 0
    map.set(key, current + (Number.isFinite(item.actualPlannedHours) ? item.actualPlannedHours ?? 0 : 0))
    return map
  }, new Map<string, number>())

  const planTotalHoursByKey = planLoads.reduce((map, item) => {
    const key = makePlanLoadKey(item.subjectId, item.subjectName, item.classTypeId)
    map.set(key, getPlanLoadTotalHours(item))
    return map
  }, new Map<string, number>())
  const totalPlanHours = planLoads.reduce((sum, item) => sum + getPlanLoadTotalHours(item), 0)
  const totalActualHours = planLoads.reduce((sum, item) => {
    const key = makePlanLoadKey(item.subjectId, item.subjectName, item.classTypeId)
    const actual = seriesActualByPlanKey.get(key) ?? 0
    return sum + Math.min(getPlanLoadTotalHours(item), actual)
  }, 0)
  const coveredPlanItems = planLoads.reduce((sum, item) => {
    const key = makePlanLoadKey(item.subjectId, item.subjectName, item.classTypeId)
    return sum + ((seriesActualByPlanKey.get(key) ?? 0) > 0 ? 1 : 0)
  }, 0)
  const fillPercent = totalPlanHours > 0 ? Math.round((totalActualHours / totalPlanHours) * 100) : null
  const fillBarPercent = fillPercent == null ? 0 : Math.max(0, Math.min(100, fillPercent))
  const fillLabel =
    isPlanLoadsLoading
      ? 'загрузка плана…'
      : fillPercent == null
        ? 'нет данных по плану'
        : `${formatHours(totalActualHours)} / ${formatHours(totalPlanHours)} ч (${fillPercent}%)`

  const newSeriesHref = '/schedule/series/new'

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-8">
        <div className="mb-4 flex items-start justify-between gap-4 py-6">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2">
            <h1 className="text-2xl font-bold leading-8 text-black">Серии занятий</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-xs uppercase tracking-wider text-[#64748b]">Расписание</span>
              <span className="text-sm font-semibold text-[#020817]">{activeTimetable?.name ?? timetableTitle}</span>
            </div>
            <div className="hidden">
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
                  className="inline-flex items-center rounded-md text-sm font-medium text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
                >
                  ← Назад
                </Link>
              ) : (
                <div className="text-sm font-medium text-[#020817]">{timetableTitle}</div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href={newSeriesHref}
              className="hidden"
            >
              Создать серию
            </Link>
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
                className="inline-flex items-center rounded-md text-sm font-semibold text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
              >
                ← Назад
              </Link>
            ) : null}
          </div>
        </div>

        <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-white px-5 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          <div className="flex flex-wrap gap-2">
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный план</span>
              <span className="text-sm font-semibold text-[#020817]">{staticPlan}</span>
            </div>
            {seriesCtx.subPlanId ? (
              <>
                <div className="rounded-md bg-[#f8fafc] px-3 py-2">
                  <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">
                    Подплан{staticSubPlanNumber ? ` №${staticSubPlanNumber}` : ''}
                  </span>
                  <span className="text-sm font-semibold text-[#020817]">{staticSubPlan}</span>
                  <span className="ml-2 text-xs text-[#64748b]">ID: {seriesCtx.subPlanId}</span>
                </div>
              </>
            ) : null}
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный год</span>
              <span className="text-sm font-semibold text-[#020817]">{staticYear}</span>
            </div>
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Семестр</span>
              <span className="text-sm font-semibold text-[#020817]">{staticSemester}</span>
            </div>
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Курс</span>
              <span className="text-sm font-semibold text-[#020817]">{staticCourse}</span>
            </div>
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Уровень образования</span>
              <span className="text-sm font-semibold text-[#020817]">{staticTypeBusiness}</span>
            </div>
            <div className="rounded-md bg-[#f8fafc] px-3 py-2">
              <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Форма обучения</span>
              <span className="text-sm font-semibold text-[#020817]">{staticFormEduc}</span>
            </div>
            {seriesCtx.subPlanId ? (
              <div className="rounded-md bg-[#f8fafc] px-3 py-2">
                <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Студентов</span>
                <span className="text-sm font-semibold text-[#020817]">{staticStudents}</span>
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3">
            <div className="flex min-w-[280px] flex-1 flex-wrap items-center gap-3">
              <div>
                <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Заполнение</span>
                <span className="text-sm font-semibold text-[#020817]">{fillLabel}</span>
                <span className="ml-2 text-xs text-[#64748b]">
                  позиций: {coveredPlanItems}/{planLoads.length} · серий: {series.length}
                </span>
              </div>
              <div className="h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-[#e2e8f0]">
                <div className="h-full rounded-full bg-[#3b7fb3]" style={{ width: `${fillBarPercent}%` }} />
              </div>
            </div>
            <Link
              href={newSeriesHref}
              className={primaryButtonClassName}
            >
              Создать серию
            </Link>
          </div>
        </div>

        {!seriesCtx.educPlanId ? (
          <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-6 py-4 text-sm text-[#475569]">
            Учебный план не выбран. Это нормально для неплановых серий (например, концерты и другие мероприятия).
          </div>
        ) : null}

        <div className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          {isTimetablesLoading ? (
            <div className="text-center py-12">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-[#64748b]">Загрузка расписаний...</p>
            </div>
          ) : !selectedTimetableId ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🗓️</div>
              <h3 className="mb-2 text-xl font-semibold text-black">Нет доступных расписаний</h3>
              <p className="text-[#64748b]">
                Для факультета "{selectedFaculty.name}" не найдено расписаний. Добавьте расписание, чтобы продолжить работу с сериями.
              </p>
            </div>
          ) : isSeriesLoading ? (
            <div className="text-center py-12">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-[#64748b]">Загрузка серий...</p>
            </div>
          ) : series.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📋</div>
              <h3 className="mb-2 text-xl font-semibold text-black">Нет созданных серий</h3>
              <p className="mb-6 text-[#64748b]">Создайте первую серию занятий для факультета "{selectedFaculty.name}"</p>
              <Link
                href={newSeriesHref}
                className={primaryButtonClassName}
              >
                Создать серию
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Предмет</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Тип</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Преподаватель</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">По УП</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">ПЛАН</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Занятий</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Создано</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] bg-white">
                  {series.map((item) => {
                    const rowPlanKey = makePlanLoadKey(item.subjectId, item.subject, item.classTypeId)
                    const rowPlanHours = planTotalHoursByKey.get(rowPlanKey) ?? item.planHours

                    return (
                    <tr
                      key={item.id}
                      className="group cursor-pointer border-l-4 border-l-transparent transition-colors hover:border-l-[#3b7fb3] hover:bg-[#f8fafc] focus-within:bg-[#f8fafc]"
                      onClick={() => router.push(`/schedule/series/${item.id}`)}
                      title="Открыть редактор серии"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-sm font-semibold text-[#020817] group-hover:text-[#2f6f9f]">{item.subject}</div>
                          <span className="text-xs text-[#3b7fb3] opacity-0 transition-opacity group-hover:opacity-100">
                            Открыть
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex rounded-full bg-[#3b7fb3]/12 px-2 py-1 text-xs font-semibold text-[#2f6f9f]">{item.lessonType}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#020817]">{item.teacherName}</td>
                      <td className="px-6 py-4 text-sm text-[#020817]">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getPlanHoursClasses(rowPlanHours)}`}>
                          {formatHours(rowPlanHours)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#020817]">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getActualHoursClasses(rowPlanHours, item.actualPlannedHours)}`}>
                          {formatHours(item.actualPlannedHours)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#020817]">{item.lessonsCount}</td>
                      <td className="px-6 py-4 text-sm text-[#64748b]">
                        <div className="flex items-center justify-between gap-3">
                          <span>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('ru-RU') : '—'}</span>
                          <span className="text-lg leading-none text-[#7fb0d4] transition-transform group-hover:translate-x-1 group-hover:text-[#3b7fb3]">
                            ›
                          </span>
                        </div>
                      </td>
                    </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
      <AppFooter />
    </div>
  )
}
