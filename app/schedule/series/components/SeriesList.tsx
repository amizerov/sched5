'use client'

import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'
import { useSeriesContext } from '../../SeriesContext'
import {
  getEducStageOptions,
  getEducPlanSummary,
  fetchPlannedLoadsWithSeries,
  getPlanLoadItems,
  getSelectedSubPlanSummary,
  getSeriesList,
  getTimetablesByFaculty,
  type EducStageOption,
  type PlannedLoadWithSeriesItem,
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
  studentCount: number | null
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

function getPlannedLoadCoverage(item: PlannedLoadWithSeriesItem): string {
  if (item.seriesCount <= 0) return '—'

  const expectedStudents = Number(item.studentCount)
  const coveredStudents = Number(item.coveredStudentsCount)
  if (!Number.isFinite(coveredStudents) || coveredStudents <= 0) return '0'

  const planHours = getPlanLoadTotalHours(item)
  const coveredHours = item.series.reduce((sum, seriesItem) => {
    const plannedHours = Number(seriesItem.plannedHours)
    return sum + (Number.isFinite(plannedHours) && plannedHours > 0 ? plannedHours : 0)
  }, 0)

  if (!Number.isFinite(planHours) || planHours <= 0 || !Number.isFinite(expectedStudents) || expectedStudents <= 0) {
    return 'не рассчитано'
  }

  const hoursRatio = coveredHours / planHours
  const studentsRatio = coveredStudents / expectedStudents
  const coveragePercent = Math.min(100, Math.round(Math.min(hoursRatio, studentsRatio) * 100))

  return `${Math.max(0, coveragePercent)}%`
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
const primaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const secondaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'

export default function SeriesList() {
  const router = useRouter()
  const { state: seriesCtx, setState: setSeriesCtx } = useSeriesContext()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const selectedFacultyId = selectedFaculty?.id ?? null
  const [isLoading, setIsLoading] = useState(true)

  const [series, setSeries] = useState<SeriesSummary[]>([])
  const [isSeriesLoading, setIsSeriesLoading] = useState(false)
  const [planLoads, setPlanLoads] = useState<PlanLoadSummary[]>([])
  const [plannedLoads, setPlannedLoads] = useState<PlannedLoadWithSeriesItem[]>([])
  const [isPlanLoadsLoading, setIsPlanLoadsLoading] = useState(false)

  const [timetables, setTimetables] = useState<TimetableListItem[]>([])
  const [selectedTimetableId, setSelectedTimetableId] = useState<number | null>(null)
  const [isTimetablesLoading, setIsTimetablesLoading] = useState(false)

  const [educPlanName, setEducPlanName] = useState<string | null>(null)
  const [isEducPlanLoading, setIsEducPlanLoading] = useState(false)
  const [subPlanStudentCount, setSubPlanStudentCount] = useState<number | null>(null)
  const [subPlanNumber, setSubPlanNumber] = useState<string | null>(null)
  const [educStages, setEducStages] = useState<EducStageOption[]>([])
  const [selectedEducStageId, setSelectedEducStageId] = useState(1)
  const [expandedLoadKeys, setExpandedLoadKeys] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    let isCancelled = false

    getEducStageOptions()
      .then((items) => {
        if (isCancelled) return
        setEducStages(items)
        if (items.some((item) => item.id === 1)) {
          setSelectedEducStageId(1)
        } else if (items[0]) {
          setSelectedEducStageId(items[0].id)
        }
      })
      .catch((error) => {
        console.error('Failed to load education stages', error)
        if (!isCancelled) {
          setEducStages([])
          setSelectedEducStageId(1)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [])

  useEffect(() => {
    if (!selectedFacultyId) {
      setTimetables([])
      setIsTimetablesLoading(false)
      return
    }

    let isCancelled = false

    if (process.env.NODE_ENV === 'development') {
      console.log('[SeriesList] load timetables', {
        facultyId: selectedFacultyId
      })
    }

    setIsTimetablesLoading(true)
    getTimetablesByFaculty(selectedFacultyId)
      .then((items) => {
        if (isCancelled) return

        const list = items || []
        setTimetables(list)
      })
      .catch((e) => {
        if (isCancelled) return
        console.error('Failed to load timetables', e)
        setTimetables([])
      })
      .finally(() => {
        if (!isCancelled) {
          setIsTimetablesLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [selectedFacultyId])

  useEffect(() => {
    const contextTimetableId = seriesCtx.timetableId
    const nextTimetableId =
      contextTimetableId && timetables.some((item) => item.id === contextTimetableId)
        ? contextTimetableId
        : timetables[0]?.id ?? null

    setSelectedTimetableId((current) => (
      current === nextTimetableId ? current : nextTimetableId
    ))

    if (nextTimetableId !== null && contextTimetableId !== nextTimetableId) {
      setSeriesCtx({ timetableId: nextTimetableId })
    }
  }, [timetables, seriesCtx.timetableId, setSeriesCtx])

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
    const facultyId = selectedFacultyId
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
    selectedFacultyId,
    seriesCtx.educPlanId,
    seriesCtx.subPlanId,
    seriesCtx.academicYearStart,
    seriesCtx.kurs,
    seriesCtx.semestr,
    seriesCtx.formEducId,
    seriesCtx.typeBusinessId
  ])

  useEffect(() => {
    if (!selectedFacultyId) {
      setSeries([])
      setIsSeriesLoading(false)
      return
    }
    if (!selectedTimetableId) {
      setSeries([])
      setIsSeriesLoading(false)
      return
    }

    let isCancelled = false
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
        if (isCancelled) return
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
            studentCount: s.studentCount ?? null,
            createdAt: s.createdAt || '',
            lessonsCount: s.lessonsCount || 0
          }))
        )
      })
      .catch((e) => {
        if (isCancelled) return
        console.error('Failed to load series list', e)
        setSeries([])
      })
      .finally(() => {
        if (!isCancelled) {
          setIsSeriesLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [selectedFacultyId, selectedTimetableId, seriesCtx.educPlanId, seriesCtx.subPlanId, seriesCtx.kurs, seriesCtx.typeBusinessId, seriesCtx.formEducId, seriesCtx.academicYearStart])

  useEffect(() => {
    if (
      !selectedFacultyId ||
      !selectedTimetableId ||
      !seriesCtx.educPlanId ||
      !seriesCtx.academicYearStart ||
      !seriesCtx.kurs ||
      !seriesCtx.semestr
    ) {
      setPlanLoads([])
      setPlannedLoads([])
      setIsPlanLoadsLoading(false)
      return
    }

    let isCancelled = false

    if (process.env.NODE_ENV === 'development') {
      console.log('[SeriesList] load plan data', {
        facultyId: selectedFacultyId,
        timetableId: selectedTimetableId,
        educPlanId: seriesCtx.educPlanId,
        subPlanId: seriesCtx.subPlanId,
        academicYearStart: seriesCtx.academicYearStart,
        kurs: seriesCtx.kurs,
        semestr: seriesCtx.semestr
      })
    }

    setIsPlanLoadsLoading(true)

    Promise.all([
      getPlanLoadItems({
        facultyId: selectedFacultyId,
        educPlanId: seriesCtx.educPlanId,
        subPlanId: seriesCtx.subPlanId,
        academicYearStart: seriesCtx.academicYearStart,
        kurs: seriesCtx.kurs,
        semestr: seriesCtx.semestr,
        formEducId: seriesCtx.formEducId,
        typeBusinessId: seriesCtx.typeBusinessId
      }),
      fetchPlannedLoadsWithSeries({
        scheduleId: selectedTimetableId,
        facultyId: selectedFacultyId,
        educPlanId: seriesCtx.educPlanId,
        subPlanId: seriesCtx.subPlanId,
        academicYearStart: seriesCtx.academicYearStart,
        kurs: seriesCtx.kurs,
        semestr: seriesCtx.semestr,
        formEducId: seriesCtx.formEducId,
        typeBusinessId: seriesCtx.typeBusinessId
      })
    ])
      .then(([items, loadItems]) => {
        if (isCancelled) return
        setPlanLoads(items || [])
        setPlannedLoads(loadItems || [])
      })
      .catch((error) => {
        if (isCancelled) return
        console.error('Failed to load plan loads', error)
        setPlanLoads([])
        setPlannedLoads([])
      })
      .finally(() => {
        if (!isCancelled) {
          setIsPlanLoadsLoading(false)
        }
      })

    return () => {
      isCancelled = true
    }
  }, [
    selectedFacultyId,
    selectedTimetableId,
    seriesCtx.academicYearStart,
    seriesCtx.educPlanId,
    seriesCtx.formEducId,
    seriesCtx.kurs,
    seriesCtx.semestr,
    seriesCtx.subPlanId,
    seriesCtx.typeBusinessId
  ])

  const openSeriesEditorForLoad = (load: PlannedLoadWithSeriesItem) => {
    setSeriesCtx({
      subjectId: load.subjectId,
      subjectName: load.subjectName,
      lessonTypeId: load.classTypeId,
      lessonTypeName: load.classTypeName,
      compTermId: load.compTermId,
      hoursPerWeek: load.hours,
      weeksCount: load.weeksCount,
      totalHours: load.totalHours
    })
    router.push('/schedule/series/new')
  }

  const makeLoadRowKey = (load: PlannedLoadWithSeriesItem): string => {
    return `${load.compTermId ?? load.subjectId}|${load.subjectId}|${load.classTypeId}`
  }

  const toggleLoadExpanded = (load: PlannedLoadWithSeriesItem) => {
    if (load.seriesCount <= 0) return
    const key = makeLoadRowKey(load)
    setExpandedLoadKeys((current) => {
      const next = new Set(current)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  if (isLoading) {
    return (
      <AppShell mainClassName="flex items-center justify-center px-4 py-12">
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
            <p className="text-sm text-[#64748b]">Загрузка...</p>
          </div>
      </AppShell>
    )
  }

  if (!selectedFaculty) {
    return (
      <AppShell mainClassName="flex items-center justify-center px-4 py-12">
          <section className="app-card w-full max-w-[448px] px-6 py-6 text-center">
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
      </AppShell>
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

        const isTheoryStage = selectedEducStageId === 1

  return (
    <AppShell mainClassName="px-4 pb-8">
        <div className="mb-3 flex items-start justify-between gap-4 pb-3 pt-6">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2">
              <h1 className="text-2xl font-bold leading-8 text-black">Плановые нагрузки</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs uppercase tracking-wider text-[#64748b]">Расписание</span>
                <span className="text-sm font-semibold text-[#020817]">{activeTimetable?.name ?? timetableTitle}</span>
              </div>
            </div>
            <p className="text-sm font-medium text-[#64748b]">
              Серии занятий по компонентам учебного плана
              {selectedFaculty?.name ? <span> · {selectedFaculty.name}</span> : null}
            </p>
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

        <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-white px-5 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          <div className="space-y-1.5 text-sm text-[#020817]">
            <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
              <span className="min-w-0">
                <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный план</span>
                <span className="font-semibold">{staticPlan}</span>
              </span>
              {seriesCtx.subPlanId ? (
                <span className="min-w-0">
                  <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">
                    Подплан{staticSubPlanNumber ? ` №${staticSubPlanNumber}` : ''}
                  </span>
                  <span className="font-semibold">{staticSubPlan}</span>
                  <span className="ml-1 text-xs text-[#64748b]">ID: {seriesCtx.subPlanId}</span>
                </span>
              ) : null}
              <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Учебный год</span><span className="font-semibold">{staticYear}</span></span>
            </div>

            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
                <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Семестр</span><span className="font-semibold">{staticSemester}</span></span>
                <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Курс</span><span className="font-semibold">{staticCourse}</span></span>
                <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Уровень</span><span className="font-semibold">{staticTypeBusiness}</span></span>
                <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Форма</span><span className="font-semibold">{staticFormEduc}</span></span>
                {seriesCtx.subPlanId ? (
                  <span><span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Студентов</span><span className="font-semibold">{staticStudents}</span></span>
                ) : null}
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <label htmlFor="educ-stage-select" className="text-xs uppercase tracking-wider text-[#64748b]">Стадия</label>
                <select
                  id="educ-stage-select"
                  value={selectedEducStageId}
                  onChange={(event) => setSelectedEducStageId(Number(event.target.value))}
                  className="max-w-[230px] cursor-pointer bg-transparent text-sm font-semibold text-[#020817] outline-none"
                  title="Информационный выбор стадии учебного процесса. Сейчас не влияет на список серий."
                >
                  {(educStages.length ? educStages : [
                    { id: 1, name: 'теоретическое обучение' },
                    { id: 2, name: 'экзаменационная сессия' },
                    { id: 3, name: 'каникулы' }
                  ]).map((stage) => (
                    <option key={stage.id} value={stage.id}>{stage.name}</option>
                  ))}
                </select>
              </div>
            </div>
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
          </div>
        </div>

        {!seriesCtx.educPlanId ? (
          <div className="mb-6 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-6 py-4 text-sm text-[#475569]">
            Учебный план не выбран. Это нормально для неплановых серий (например, концерты и другие мероприятия).
          </div>
        ) : null}

        {!isTheoryStage ? (
          <div className="rounded-lg border border-[#dbe4ee] bg-[#f8fbff] px-6 py-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
            <h3 className="text-lg font-bold text-[#0b2b50]">Разовые события</h3>
            <p className="mt-2 text-sm leading-6 text-[#64748b]">
              Для этой стадии будут использоваться разовые события. Реализация будет добавлена позже.
            </p>
          </div>
        ) : (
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
          ) : isSeriesLoading || isPlanLoadsLoading ? (
            <div className="text-center py-12">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-[#64748b]">Загрузка плановых нагрузок...</p>
            </div>
          ) : plannedLoads.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📋</div>
              <h3 className="mb-2 text-xl font-semibold text-black">Нет плановых нагрузок</h3>
              <p className="text-[#64748b]">Для выбранного плана, подплана, курса и семестра нагрузки не найдены.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Дисциплина</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Тип</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Нагрузка</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Серий</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Покрытие</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] bg-white">
                  {plannedLoads.map((item) => {
                    const coverage = getPlannedLoadCoverage(item)
                    const loadKey = makeLoadRowKey(item)
                    const isExpanded = expandedLoadKeys.has(loadKey)
                    const canExpand = item.seriesCount > 0

                    return (
                    <Fragment key={loadKey}>
                    <tr
                      className={[
                        'border-l-4 transition-colors',
                        canExpand ? 'cursor-pointer' : '',
                        isExpanded
                          ? 'border-l-[#3b7fb3] bg-[#edf4fb]'
                          : 'border-l-transparent hover:border-l-[#3b7fb3] hover:bg-[#f8fafc]'
                      ].filter(Boolean).join(' ')}
                      onClick={() => toggleLoadExpanded(item)}
                      onKeyDown={(event) => {
                        if (!canExpand) return
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          toggleLoadExpanded(item)
                        }
                      }}
                      tabIndex={canExpand ? 0 : undefined}
                      role={canExpand ? 'button' : undefined}
                      aria-expanded={canExpand ? isExpanded : undefined}
                      title={canExpand ? (isExpanded ? 'Свернуть серии' : 'Показать серии') : undefined}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              toggleLoadExpanded(item)
                            }}
                            disabled={!canExpand}
                            className={[
                              'inline-flex h-6 w-6 items-center justify-center rounded text-[#64748b] transition-colors',
                              canExpand ? 'hover:bg-white hover:text-[#2f6f9f]' : 'opacity-30'
                            ].join(' ')}
                            aria-label={isExpanded ? 'Свернуть серии' : 'Показать серии'}
                          >
                            {canExpand ? (isExpanded ? '⌄' : '›') : '•'}
                          </button>
                          <div className="text-sm font-semibold text-[#020817]">{item.subjectName}</div>
                        </div>
                        {item.compTermId ? <div className="mt-1 text-xs text-[#64748b]">CompTerm ID: {item.compTermId}</div> : null}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex rounded-full bg-[#3b7fb3]/12 px-2 py-1 text-xs font-semibold text-[#2f6f9f]">{item.classTypeName}</span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#020817]">
                        <div className="font-semibold leading-5">{formatHours(item.hours)} ч/нед</div>
                        <div className="leading-5 text-[#475569]">{item.weeksCount ?? '—'} нед</div>
                      </td>
                      <td className="px-6 py-4 text-sm font-semibold text-[#020817]">{item.seriesCount}</td>
                      <td className="px-6 py-4 text-sm text-[#020817]">{coverage}</td>
                      <td className="px-6 py-4 text-sm text-[#020817]">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            openSeriesEditorForLoad(item)
                          }}
                          className={item.seriesCount > 0 ? secondaryButtonClassName : primaryButtonClassName}
                        >
                          {item.seriesCount > 0 ? 'Добавить серию' : 'Создать серию'}
                        </button>
                      </td>
                    </tr>
                    {isExpanded ? (
                      <tr key={`${loadKey}-details`} className="bg-[#fbfdff]">
                        <td className="px-6 pb-4 pt-0" colSpan={6}>
                          <div className="ml-10 overflow-hidden rounded-lg border border-[#dbe7f2] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                            {item.series.length > 0 ? (
                              <table className="w-full">
                                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                                  <tr>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Серия</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Преподаватель</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Студенты</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Нагрузка</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Занятий</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#e2e8f0]">
                                  {item.series.map((seriesItem) => (
                                    <tr
                                      key={`${loadKey}-series-${seriesItem.id}`}
                                      className="cursor-pointer transition-colors hover:bg-[#f8fafc]"
                                      onClick={() => router.push(`/schedule/series/${seriesItem.id}`)}
                                      onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                          event.preventDefault()
                                          router.push(`/schedule/series/${seriesItem.id}`)
                                        }
                                      }}
                                      tabIndex={0}
                                      role="button"
                                      title="Открыть редактор серии"
                                    >
                                      <td className="px-4 py-3 text-sm text-[#020817]">
                                        <span className="font-semibold">{seriesItem.name}</span>
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        {seriesItem.teacherName || 'Преподаватель не указан'}
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        {seriesItem.studentCount == null ? '—' : seriesItem.studentCount}
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        {seriesItem.plannedHours == null ? '—' : `${formatHours(seriesItem.plannedHours)} ч.`}
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        {seriesItem.lessonsCount} зан.
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : (
                              <div className="px-4 py-3 text-sm text-[#64748b]">Серии пока не созданы</div>
                            )}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}
    </AppShell>
  )
}
