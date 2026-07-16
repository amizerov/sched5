'use client'

import { Fragment, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, WandSparkles } from 'lucide-react'
import AppShell from '@/components/AppShell'
import PrepodPicker from '@/components/modals/PrepodPicker'
import CompatibleSeriesPicker from '@/components/modals/CompatibleSeriesPicker'
import { autoFillScheduleV1 } from '@/lib/autosched/v1'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'
import { summarizeLoadCoverage } from '@/lib/loadCoverage'
import { useSeriesContext } from '../../SeriesContext'
import {
  getEducPlanSummary,
  getTimetablesByFaculty,
  loadSeriesPageData,
  savePlanLoadPrepod,
  type CompatibleSeriesInput,
  type EducStageOption,
  type PlannedLoadWithSeriesItem,
  type SeriesListItem,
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

function mapSeriesSummary(item: SeriesListItem): SeriesSummary {
  return {
    id: item.id,
    subjectId: item.subjectId ?? null,
    subject: stripLessonTypeFromSeriesName(item.name, item.classTypeId),
    teacherName: formatOptionalName(item.teacherName),
    year: item.academicYear || '—',
    semester: formatSemester(item.periodName),
    classTypeId: item.classTypeId ?? null,
    lessonType: classTypeLabel(item.classTypeId),
    planHours: item.hoursLoad ?? null,
    actualPlannedHours: item.actualPlannedHours ?? null,
    studentCount: item.studentCount ?? null,
    createdAt: item.createdAt || '',
    lessonsCount: item.lessonsCount || 0
  }
}

function formatHours(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

const WEEKDAY_SHORT_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

function formatSeriesSlot(slot: PlannedLoadWithSeriesItem['series'][number]['slotSummaries'][number]): string {
  const dayLabel = WEEKDAY_SHORT_LABELS[slot.dayOfWeek] ?? `День ${slot.dayOfWeek + 1}`
  const pairLabel = slot.pairNumber == null ? 'пара не указана' : `${slot.pairNumber} пара`
  return `${dayLabel} · ${pairLabel} · ${slot.roomName || 'аудитория не указана'}`
}

function formatStudentCount(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return 'Количество студентов не указано'
  const normalized = Math.max(0, Math.trunc(value))
  const mod100 = normalized % 100
  const mod10 = normalized % 10
  const label = mod100 >= 11 && mod100 <= 14
    ? 'студентов'
    : mod10 === 1
      ? 'студент'
      : mod10 >= 2 && mod10 <= 4
        ? 'студента'
        : 'студентов'
  return `${normalized} ${label}`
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
  if (!item.isSchedulable || item.coverageStatus === 'not_applicable') return '—'
  if (item.seriesCount <= 0) return '—'
  if (item.coveragePercent == null) return 'не рассчитано'

  const coveragePercent = Number(item.coveragePercent)
  return Number.isFinite(coveragePercent) ? `${Math.min(100, Math.max(0, coveragePercent))}%` : 'не рассчитано'
}

const replacementLabels: Record<Exclude<PlannedLoadWithSeriesItem['replacementKind'], 'NONE'>, string> = {
  MFK_CHOICE: 'МФК · выбор студента',
  STUDENT_CHOICE: 'Выбор конкретной дисциплины',
  FUNCTIONAL_REPLACEMENT: 'Определяется по траектории',
  REPLACEMENT: 'Требуется замена',
  TECHNICAL_PLACEHOLDER: 'Техническая компонента'
}

function replacementCreateHint(item: PlannedLoadWithSeriesItem): string {
  if (item.replacementKind === 'MFK_CHOICE') return 'Серия создаётся для конкретного МФК'
  if (item.replacementKind === 'STUDENT_CHOICE') return 'Серия создаётся для выбранной дисциплины'
  return 'Сначала требуется конкретизация'
}

function isClarificationRequired(item: PlannedLoadWithSeriesItem): boolean {
  return !item.isSchedulable
}

const studentHoursFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })
const SMALL_AUDIENCE_LIMIT = 3

function formatStudentHours(value: number): string {
  return studentHoursFormatter.format(Math.max(0, Math.round(value)))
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
  isSchedulable: boolean
}

interface LoadTeacherSelection {
  id: number | null
  name: string
}

type CompatiblePickerInput = CompatibleSeriesInput & { subjectName: string }
const primaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const secondaryButtonClassName = 'inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const EDUC_STAGE_OPTIONS: EducStageOption[] = [
  { id: 1, name: 'теоретическое обучение' },
  { id: 2, name: 'экзаменационная сессия' },
  { id: 3, name: 'каникулы' }
]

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
  const [hasTimetablesLoaded, setHasTimetablesLoaded] = useState(false)
  const [loadedPageDataKey, setLoadedPageDataKey] = useState<string | null>(null)

  const [educPlanName, setEducPlanName] = useState<string | null>(null)
  const [isEducPlanLoading, setIsEducPlanLoading] = useState(false)
  const [subPlanStudentCount, setSubPlanStudentCount] = useState<number | null>(null)
  const [subPlanNumber, setSubPlanNumber] = useState<string | null>(null)
  const educStages = EDUC_STAGE_OPTIONS
  const [selectedEducStageId, setSelectedEducStageId] = useState(1)
  const [expandedLoadKeys, setExpandedLoadKeys] = useState<Set<string>>(() => new Set())
  const [teacherSelections, setTeacherSelections] = useState<Record<string, LoadTeacherSelection>>({})
  const [teacherPickerLoad, setTeacherPickerLoad] = useState<PlannedLoadWithSeriesItem | null>(null)
  const [isTeacherSaving, setIsTeacherSaving] = useState(false)
  const [isAutoFilling, setIsAutoFilling] = useState(false)
  const [autoFillAudienceId, setAutoFillAudienceId] = useState<number | null>(null)
  const [autoFillFeedback, setAutoFillFeedback] = useState<{
    kind: 'success' | 'error'
    message: string
  } | null>(null)
  const [pageDataRefreshVersion, setPageDataRefreshVersion] = useState(0)
  const [compatiblePickerInput, setCompatiblePickerInput] = useState<CompatiblePickerInput | null>(null)
  const pageDataKey = selectedFacultyId
    && selectedTimetableId
    && seriesCtx.educPlanId
    && seriesCtx.academicYearStart
    && seriesCtx.kurs
    && seriesCtx.semestr
    ? JSON.stringify([
        selectedFacultyId,
        selectedTimetableId,
        seriesCtx.educPlanId,
        seriesCtx.subPlanId,
        seriesCtx.academicYearStart,
        seriesCtx.kurs,
        seriesCtx.semestr,
        seriesCtx.formEducId,
        seriesCtx.typeBusinessId
      ])
    : null

  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (!seriesCtx.defaultPrepodLoadKey || !seriesCtx.defaultPrepodName) return
    setTeacherSelections((current) => {
      const existing = current[seriesCtx.defaultPrepodLoadKey!]
      if (existing?.id === seriesCtx.defaultPrepodId && existing.name === seriesCtx.defaultPrepodName) {
        return current
      }
      return {
        ...current,
        [seriesCtx.defaultPrepodLoadKey!]: {
          id: seriesCtx.defaultPrepodId,
          name: seriesCtx.defaultPrepodName!
        }
      }
    })
  }, [seriesCtx.defaultPrepodId, seriesCtx.defaultPrepodLoadKey, seriesCtx.defaultPrepodName])

  useEffect(() => {
    if (!selectedFacultyId) {
      setTimetables([])
      setIsTimetablesLoading(false)
      setHasTimetablesLoaded(false)
      return
    }

    let isCancelled = false

    if (process.env.NODE_ENV === 'development') {
      console.log('[SeriesList] load timetables', {
        facultyId: selectedFacultyId
      })
    }

    setIsTimetablesLoading(true)
    setHasTimetablesLoaded(false)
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
          setHasTimetablesLoaded(true)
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

    if (nextTimetableId !== null) {
      const nextTimetableName = timetables.find((item) => item.id === nextTimetableId)?.name ?? null
      if (contextTimetableId !== nextTimetableId || seriesCtx.timetableName !== nextTimetableName) {
        setSeriesCtx({ timetableId: nextTimetableId, timetableName: nextTimetableName })
      }
    }
  }, [timetables, seriesCtx.timetableId, seriesCtx.timetableName, setSeriesCtx])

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
    if (
      !pageDataKey ||
      !selectedFacultyId ||
      !selectedTimetableId ||
      !seriesCtx.educPlanId ||
      !seriesCtx.academicYearStart ||
      !seriesCtx.kurs ||
      !seriesCtx.semestr
    ) {
      setSeries([])
      setPlanLoads([])
      setPlannedLoads([])
      setSubPlanStudentCount(null)
      setSubPlanNumber(null)
      setIsSeriesLoading(false)
      setIsPlanLoadsLoading(false)
      setLoadedPageDataKey(null)
      return
    }

    let isCancelled = false
    const requestKey = pageDataKey

    if (process.env.NODE_ENV === 'development') {
      console.log('[SeriesList] load page data', {
        facultyId: selectedFacultyId,
        scheduleId: selectedTimetableId,
        educPlanId: seriesCtx.educPlanId,
        subPlanId: seriesCtx.subPlanId,
        academicYearStart: seriesCtx.academicYearStart,
        kurs: seriesCtx.kurs,
        semestr: seriesCtx.semestr
      })
    }

    setIsSeriesLoading(true)
    setIsPlanLoadsLoading(true)

    loadSeriesPageData({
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
      .then((data) => {
        if (isCancelled) return
        setSeries((data.series ?? []).map(mapSeriesSummary))
        setPlanLoads(data.planLoads ?? [])
        const nextPlannedLoads = data.plannedLoads ?? []
        setPlannedLoads(nextPlannedLoads)
        setAutoFillAudienceId(data.autoFillAudienceId ?? null)
        setTeacherSelections(Object.fromEntries(
          nextPlannedLoads
            .filter((load) => Boolean(load.defaultPrepodName))
            .map((load) => [
              makeLoadRowKey(load),
              { id: load.defaultPrepodId, name: load.defaultPrepodName! }
            ])
        ))
        setSubPlanStudentCount(data.subPlanSummary?.studentCount ?? null)
        setSubPlanNumber(data.subPlanSummary?.subPlanNumber ?? null)
        if (data.subPlanSummary) {
          setSeriesCtx({
            subPlanNumber: data.subPlanSummary.subPlanNumber,
            studentCount: data.subPlanSummary.studentCount
          })
        }
        setLoadedPageDataKey(requestKey)
      })
      .catch((error) => {
        if (isCancelled) return
        console.error('Failed to load series page data', error)
        setSeries([])
        setPlanLoads([])
        setPlannedLoads([])
        setAutoFillAudienceId(null)
        setSubPlanStudentCount(null)
        setSubPlanNumber(null)
        setLoadedPageDataKey(requestKey)
      })
      .finally(() => {
        if (!isCancelled) {
          setIsSeriesLoading(false)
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
    seriesCtx.typeBusinessId,
    setSeriesCtx,
    pageDataKey,
    pageDataRefreshVersion
  ])

  const openSeriesEditorForLoad = (load: PlannedLoadWithSeriesItem) => {
    if (isClarificationRequired(load)) return
    const selectedTeacher = teacherSelections[makeLoadRowKey(load)]
    setSeriesCtx({
      source: 'subplan',
      planFlow: null,
      subjectId: load.subjectId,
      subjectName: load.subjectName,
      lessonTypeId: load.classTypeId,
      lessonTypeName: load.classTypeName,
      compTermId: load.compTermId,
      hoursPerWeek: load.hours,
      weeksCount: load.weeksCount,
      totalHours: load.totalHours,
      defaultPrepodId: selectedTeacher?.id ?? null,
      defaultPrepodName: selectedTeacher?.name ?? null,
      defaultPrepodLoadKey: makeLoadRowKey(load),
      subPlanNumber,
      studentCount: subPlanStudentCount,
      timetableName: timetables.find((item) => item.id === selectedTimetableId)?.name ?? seriesCtx.timetableName ?? null
    })
    router.push('/schedule/series/new')
  }

  const openSeriesEditor = (seriesId: string) => {
    setSeriesCtx({
      subPlanNumber,
      studentCount: subPlanStudentCount,
      timetableName: timetables.find((item) => item.id === selectedTimetableId)?.name ?? seriesCtx.timetableName ?? null
    })
    router.push(`/schedule/series/${seriesId}`)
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

  const isPageLoading =
    !hasTimetablesLoaded ||
    isTimetablesLoading ||
    (timetables.length > 0 && !activeTimetable) ||
    (pageDataKey !== null && loadedPageDataKey !== pageDataKey) ||
    isSeriesLoading ||
    isPlanLoadsLoading

  const timetableTitle = isPageLoading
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

  const schedulablePlanLoads = planLoads.filter((item) => item.isSchedulable)
  const schedulablePlannedLoads = plannedLoads.filter((item) => item.isSchedulable)
  const totalPlanHours = schedulablePlanLoads.reduce((sum, item) => sum + getPlanLoadTotalHours(item), 0)
  const totalActualHours = schedulablePlanLoads.reduce((sum, item) => {
    const key = makePlanLoadKey(item.subjectId, item.subjectName, item.classTypeId)
    const actual = seriesActualByPlanKey.get(key) ?? 0
    return sum + Math.min(getPlanLoadTotalHours(item), actual)
  }, 0)
  const coveredPlanItems = schedulablePlannedLoads.reduce((sum, item) => {
    const coveredStudentHours = Number(item.coveredStudentHours)
    return sum + (Number.isFinite(coveredStudentHours) && coveredStudentHours > 0 ? 1 : 0)
  }, 0)
  const coverageSummary = summarizeLoadCoverage(schedulablePlannedLoads)
  const totalPlannedStudentHours = coverageSummary.plannedStudentHours
  const totalCoveredStudentHours = coverageSummary.coveredStudentHours
  const fillPercent = coverageSummary.coveragePercent
  const fillBarPercent = fillPercent == null ? 0 : Math.max(0, Math.min(100, fillPercent))
  const fillLabel =
    isPageLoading
      ? 'загрузка…'
      : fillPercent == null
        ? 'нет данных по плану'
        : `${fillPercent}%`
  const coverageTooltip = !isPageLoading && fillPercent != null
    ? `${formatStudentHours(totalCoveredStudentHours)} из ${formatStudentHours(totalPlannedStudentHours)} студенто-часов · плановый объём: ${formatHours(totalActualHours)} / ${formatHours(totalPlanHours)} ч · позиций: ${coveredPlanItems}/${schedulablePlannedLoads.length} · серий: ${series.length}`
    : isPageLoading
      ? 'Расчёт покрытия нагрузки выполняется'
      : 'Нет данных для расчёта покрытия нагрузки'

  const isTheoryStage = selectedEducStageId === 1
  const canAutoFill = Boolean(
    selectedFacultyId
    && selectedTimetableId
    && seriesCtx.educPlanId
    && seriesCtx.subPlanId
    && seriesCtx.academicYearStart
    && seriesCtx.kurs
    && seriesCtx.semestr
  )
  const autoFillEligibleLoads = plannedLoads.filter((load) => {
    const coveragePercent = Number(load.coveragePercent)
    const isFullyCovered = Number.isFinite(coveragePercent) && coveragePercent >= 100
    return !isClarificationRequired(load)
      && load.seriesCount === 0
      && !isFullyCovered
  })
  const allAutoFillTeachersSelected = autoFillEligibleLoads.every((load) => {
    const prepodId = teacherSelections[makeLoadRowKey(load)]?.id ?? load.defaultPrepodId
    return Number.isFinite(Number(prepodId)) && Number(prepodId) > 0
  })
  const showAutoFillButton = Boolean(
    canAutoFill
    && isTheoryStage
    && !isPageLoading
    && autoFillAudienceId
    && autoFillEligibleLoads.length > 0
    && allAutoFillTeachersSelected
  )

  const handleAutoFill = async () => {
    const facultyId = selectedFacultyId
    const timetableId = selectedTimetableId
    const educPlanId = seriesCtx.educPlanId
    const subPlanId = seriesCtx.subPlanId
    const academicYearStart = seriesCtx.academicYearStart
    const kurs = seriesCtx.kurs
    const semestr = seriesCtx.semestr

    if (!facultyId || !timetableId || !educPlanId || !subPlanId || !academicYearStart || !kurs || !semestr) {
      setAutoFillFeedback({
        kind: 'error',
        message: 'Не выбран полный контекст расписания, плана, подплана, курса и семестра.'
      })
      return
    }

    setIsAutoFilling(true)
    setAutoFillFeedback(null)

    try {
      const result = await autoFillScheduleV1({
        timetableId,
        facultyId,
        educPlanId,
        subPlanId,
        academicYearStart,
        kurs,
        semestr,
        formEducId: seriesCtx.formEducId,
        typeBusinessId: seriesCtx.typeBusinessId,
        audienceId: autoFillAudienceId
      })

      setAutoFillFeedback({
        kind: result.success ? 'success' : 'error',
        message: result.message
      })

      if (result.success) {
        setPageDataRefreshVersion((current) => current + 1)
      }
    } catch (error) {
      console.error('[SeriesList] auto fill failed', error)
      setAutoFillFeedback({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Не удалось автоматически заполнить расписание.'
      })
    } finally {
      setIsAutoFilling(false)
    }
  }

  const buildCompatibleSeriesInput = (load: PlannedLoadWithSeriesItem): CompatiblePickerInput | null => {
    const requiredContext = {
      timetableId: selectedTimetableId,
      facultyId: selectedFacultyId,
      educPlanId: seriesCtx.educPlanId,
      subPlanId: seriesCtx.subPlanId,
      academicYearStart: seriesCtx.academicYearStart,
      kurs: seriesCtx.kurs,
      semestr: seriesCtx.semestr,
      compTermId: load.compTermId,
      subjectId: load.subjectId,
      classTypeId: load.classTypeId,
      hoursPerWeek: load.hours,
      weeksCount: load.weeksCount
    }
    const hasInvalidRequiredValue = Object.values(requiredContext).some((value) => (
      value == null || !Number.isFinite(Number(value)) || Number(value) <= 0
    ))
    if (hasInvalidRequiredValue) return null

    const parsedSubPlanNumber = Number(String(subPlanNumber ?? '').replace(/[^0-9-]/g, ''))
    return {
      timetableId: Number(selectedTimetableId),
      facultyId: Number(selectedFacultyId),
      educPlanId: Number(seriesCtx.educPlanId),
      subPlanId: Number(seriesCtx.subPlanId),
      subPlanNumber: Number.isFinite(parsedSubPlanNumber) ? parsedSubPlanNumber : 0,
      compTermId: Number(load.compTermId),
      subjectId: Number(load.subjectId),
      subjectName: load.subjectName,
      classTypeId: Number(load.classTypeId),
      hoursPerWeek: Number(load.hours),
      weeksCount: Number(load.weeksCount),
      academicYearStart: Number(seriesCtx.academicYearStart),
      kurs: Number(seriesCtx.kurs),
      semestr: Number(seriesCtx.semestr),
      formEducId: seriesCtx.formEducId,
      typeBusinessId: seriesCtx.typeBusinessId,
      preferredPrepodId: teacherSelections[makeLoadRowKey(load)]?.id ?? load.defaultPrepodId
    }
  }

  const openCompatibleSeriesPicker = (load: PlannedLoadWithSeriesItem) => {
    const input = buildCompatibleSeriesInput(load)
    if (!input) {
      setAutoFillFeedback({
        kind: 'error',
        message: `Невозможно подобрать общую серию для CompTerm ID ${load.compTermId ?? '—'}: не заполнен контекст плана, подплана, курса, семестра или нагрузки.`
      })
      return
    }
    setAutoFillFeedback(null)
    setCompatiblePickerInput(input)
  }

  const showLoadActionColumn = plannedLoads.some((item) => {
    if (isClarificationRequired(item)) return true
    const coveragePercent = Number(item.coveragePercent)
    const isFullyCovered = Number.isFinite(coveragePercent) && coveragePercent >= 100
    return !item.sharedSeriesId && !(isFullyCovered && item.seriesCount > 0)
  })

  return (
    <AppShell mainClassName="px-4 pb-8">
        <div className="mb-3 flex items-start justify-between gap-4 pb-3 pt-6">
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2">
              <h1 className="text-2xl font-bold leading-8 text-black">Рабочий план</h1>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-xs uppercase tracking-wider text-[#64748b]">Расписание</span>
                <span className="text-sm font-semibold text-[#020817]">{activeTimetable?.name ?? timetableTitle}</span>
              </div>
            </div>
            <p className="text-sm font-medium text-[#64748b]">
              Плановые нагрузки учбного плана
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
                  {educStages.map((stage) => (
                    <option key={stage.id} value={stage.id}>{stage.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-3"
            title={coverageTooltip}
            aria-label={coverageTooltip}
          >
            <div className="flex min-w-[280px] flex-1 flex-wrap items-center gap-3">
              <div>
                <span className="mr-1 text-xs uppercase tracking-wider text-[#64748b]">Покрытие нагрузок подплана</span>
                <span className="text-sm font-semibold text-[#020817]">{fillLabel}</span>
              </div>
              <div className="h-2 w-full max-w-[220px] overflow-hidden rounded-full bg-[#e2e8f0]">
                <div className="h-full rounded-full bg-[#3b7fb3]" style={{ width: `${fillBarPercent}%` }} />
              </div>
            </div>
            {showAutoFillButton ? (
              <button
                type="button"
                onClick={handleAutoFill}
                disabled={isAutoFilling}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md border border-[#2f6f9f] bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 disabled:cursor-not-allowed disabled:border-[#94b9d2] disabled:bg-[#9fc5dc]"
                title="Автоматически создать серии для незаполненных нагрузок"
              >
                <WandSparkles
                  aria-hidden="true"
                  className={`h-4 w-4 ${isAutoFilling ? 'animate-pulse' : ''}`}
                  strokeWidth={2}
                />
                {isAutoFilling ? 'Заполнение…' : 'Заполнить автоматом'}
              </button>
            ) : null}
          </div>
          {autoFillFeedback ? (
            <div
              role={autoFillFeedback.kind === 'error' ? 'alert' : 'status'}
              className={`mt-3 rounded-md border px-3 py-2 text-sm ${
                autoFillFeedback.kind === 'success'
                  ? 'border-[#b9ddc6] bg-[#f0f9f3] text-[#176b36]'
                  : 'border-[#f2b8b5] bg-[#fff5f5] text-[#9f1d1d]'
              }`}
            >
              {autoFillFeedback.message}
            </div>
          ) : null}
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
          {isPageLoading ? (
            <div className="text-center py-12">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-[#64748b]">Загрузка данных...</p>
            </div>
          ) : !selectedTimetableId ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🗓️</div>
              <h3 className="mb-2 text-xl font-semibold text-black">Нет доступных расписаний</h3>
              <p className="text-[#64748b]">
                Для факультета "{selectedFaculty.name}" не найдено расписаний. Добавьте расписание, чтобы продолжить работу с сериями.
              </p>
            </div>
          ) : plannedLoads.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📋</div>
              <h3 className="mb-2 text-xl font-semibold text-black">Нет плановых нагрузок</h3>
              <p className="text-[#64748b]">Для выбранного плана, подплана, курса и семестра нагрузки не найдены.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full table-fixed">
                <colgroup>
                  <col style={{ width: '44%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '7%' }} />
                  <col style={{ width: '10%' }} />
                  {showLoadActionColumn ? <col style={{ width: '52px' }} /> : null}
                </colgroup>
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Дисциплина</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Тип</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Нагрузка</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Серий</th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Покрытие</th>
                    {showLoadActionColumn ? (
                      <th className="w-px px-2 py-3">
                        <span className="sr-only">Действие</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] bg-white">
                  {plannedLoads.map((item) => {
                    const coverage = getPlannedLoadCoverage(item)
                    const loadKey = makeLoadRowKey(item)
                    const isExpanded = expandedLoadKeys.has(loadKey)
                    const canExpand = item.seriesCount > 0
                    const coveragePercent = Number(item.coveragePercent)
                    const isFullyCovered = Number.isFinite(coveragePercent) && coveragePercent >= 100
                    const seriesActionLabel = item.seriesCount > 0 ? 'Добавить серию' : 'Создать серию'
                    const firstSeriesTeacherName = String(item.series[0]?.teacherName ?? '').trim()
                    const displayedTeacherName = firstSeriesTeacherName
                      || teacherSelections[loadKey]?.name
                      || 'Выбери преподавателя'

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
                      <td className="px-4 py-4">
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
                        {item.compTermId ? (
                          <>
                            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-xs text-[#64748b]">
                              <span className="shrink-0">CompTerm ID: {item.compTermId}</span>
                              {item.sharedSeriesId ? (
                                <span className="inline-flex shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-700">
                                  общая серия
                                </span>
                              ) : null}
                              {isClarificationRequired(item) ? (
                                <span className="inline-flex shrink-0 rounded-full bg-[#eaf3fb] px-2 py-0.5 font-medium text-[#2f6f9f]">
                                  {item.replacementKind !== 'NONE' ? replacementLabels[item.replacementKind] : 'Не планируется'}
                                </span>
                              ) : null}
                            </div>
                            {item.studentCount != null && item.studentCount <= SMALL_AUDIENCE_LIMIT && item.compatibleSeriesCount > 0 && !item.sharedSeriesId && !isClarificationRequired(item) ? (
                              <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    openCompatibleSeriesPicker(item)
                                  }}
                                  className="inline-flex h-7 items-center justify-center rounded-md border border-[#9db8ce] bg-white px-2.5 text-[11px] font-semibold text-[#2f6f9f] shadow-sm transition-colors hover:border-[#3b7fb3] hover:bg-[#f4f9fd] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
                                  title="Выбрать подходящую существующую серию"
                                >
                                  Выбрать похожую из {item.compatibleSeriesCount}
                                </button>
                              </div>
                            ) : null}
                            {!isClarificationRequired(item) ? (
                              <div className="mt-1.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    setTeacherPickerLoad(item)
                                  }}
                                  className="flex h-6 w-full max-w-[220px] items-center truncate rounded border border-[#e2e8f0] bg-white/70 px-2 text-left text-[11px] font-medium text-[#2f6f9f] transition-colors hover:border-[#9db8ce] hover:bg-[#f4f9fd] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
                                  title={displayedTeacherName}
                                >
                                  <span className="truncate">{displayedTeacherName}</span>
                                </button>
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex rounded-full bg-[#3b7fb3]/12 px-2 py-1 text-xs font-semibold text-[#2f6f9f]">{item.classTypeName}</span>
                      </td>
                      <td className="px-4 py-4 text-sm text-[#020817]">
                        <div className="font-semibold leading-5">{formatHours(item.hours)} ч/нед</div>
                        <div className="leading-5 text-[#475569]">{item.weeksCount ?? '—'} нед</div>
                      </td>
                      <td className="px-4 py-4 text-sm font-semibold text-[#020817]">
                        {item.isSchedulable ? (item.sharedSeriesId ? 1 : item.seriesCount) : '—'}
                      </td>
                      <td className="px-4 py-4 text-sm text-[#020817]">{coverage}</td>
                      {showLoadActionColumn ? (
                        <td className="w-px whitespace-nowrap px-2 py-4 text-sm text-[#020817]">
                          {isClarificationRequired(item) ? (
                            <div className="max-w-40 whitespace-normal text-right text-xs leading-5 text-[#64748b]">
                              {item.resolutionReason ?? replacementCreateHint(item)}
                            </div>
                          ) : item.sharedSeriesId || (isFullyCovered && item.seriesCount > 0) ? null : (
                            <div className="flex justify-end">
                              <button
                                type="button"
                                title={item.compatibleSeriesCount > 0 ? 'Создать отдельную серию' : seriesActionLabel}
                                aria-label={item.compatibleSeriesCount > 0 ? 'Создать отдельную серию' : seriesActionLabel}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  openSeriesEditorForLoad(item)
                                }}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[#cbd5e1] bg-white p-0 text-[#2f6f9f] shadow-sm transition-colors hover:border-[#9db8ce] hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
                              >
                                <Plus aria-hidden="true" className="h-5 w-5" strokeWidth={2.25} />
                              </button>
                            </div>
                          )}
                        </td>
                      ) : null}
                    </tr>
                    {isExpanded ? (
                      <tr key={`${loadKey}-details`} className="bg-[#fbfdff]">
                        <td className="px-4 pb-4 pt-0" colSpan={showLoadActionColumn ? 6 : 5}>
                          <div className="ml-10 overflow-hidden rounded-lg border border-[#dbe7f2] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
                            {item.series.length > 0 ? (
                              <table className="w-full">
                                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                                  <tr>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Серия</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Преподаватель</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Группы</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Нагрузка</th>
                                    <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-wider text-[#64748b]">Занятий</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-[#e2e8f0]">
                                  {item.series.map((seriesItem) => (
                                    <tr
                                      key={`${loadKey}-series-${seriesItem.id}`}
                                      className="cursor-pointer transition-colors hover:bg-[#f8fafc]"
                                      onClick={() => openSeriesEditor(seriesItem.id)}
                                      onKeyDown={(event) => {
                                        if (event.key === 'Enter' || event.key === ' ') {
                                          event.preventDefault()
                                          openSeriesEditor(seriesItem.id)
                                        }
                                      }}
                                      tabIndex={0}
                                      role="button"
                                      title="Открыть редактор серии"
                                    >
                                      <td className="px-4 py-3 text-sm text-[#020817]">
                                        <div className="space-y-0.5 leading-5 text-[#475569]">
                                          {seriesItem.slotSummaries.length > 0
                                            ? seriesItem.slotSummaries.map((slot, slotIndex) => (
                                                <div key={`${seriesItem.id}-slot-${slotIndex}`}>{formatSeriesSlot(slot)}</div>
                                              ))
                                            : <div>День, пара и аудитория не указаны</div>}
                                        </div>
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        {seriesItem.teacherName || 'Преподаватель не указан'}
                                      </td>
                                      <td className="px-4 py-3 text-sm text-[#475569]">
                                        <div className="font-medium text-[#020817]">
                                          {seriesItem.audienceNames.length > 0
                                            ? seriesItem.audienceNames.map((audienceName) => (
                                                <div key={`${seriesItem.id}-audience-${audienceName}`}>{audienceName}</div>
                                              ))
                                            : 'Группа не выбрана'}
                                        </div>
                                        <div className="mt-1 text-xs text-[#64748b]">
                                          {formatStudentCount(seriesItem.studentCount)}
                                        </div>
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
        <PrepodPicker
          isOpen={teacherPickerLoad != null}
          onClose={() => setTeacherPickerLoad(null)}
          onSelect={async (prepod, prepodId) => {
            if (
              !teacherPickerLoad
              || isTeacherSaving
              || selectedFacultyId == null
              || selectedTimetableId == null
              || seriesCtx.educPlanId == null
              || teacherPickerLoad.compTermId == null
            ) return
            const loadKey = makeLoadRowKey(teacherPickerLoad)
            setIsTeacherSaving(true)
            const result = await savePlanLoadPrepod({
              facultyId: selectedFacultyId,
              timetableId: selectedTimetableId,
              educPlanId: seriesCtx.educPlanId,
              subPlanId: seriesCtx.subPlanId,
              compTermId: teacherPickerLoad.compTermId,
              subjectId: teacherPickerLoad.subjectId,
              classTypeId: teacherPickerLoad.classTypeId,
              prepodId,
              prepodName: prepod
            })
            setIsTeacherSaving(false)
            if (!result.success) {
              console.error('Failed to save plan load teacher', result.message)
              return
            }
            setTeacherSelections((current) => ({
              ...current,
              [loadKey]: { id: prepodId ?? null, name: prepod }
            }))
            setSeriesCtx({
              defaultPrepodId: prepodId ?? null,
              defaultPrepodName: prepod,
              defaultPrepodLoadKey: loadKey
            })
            setTeacherPickerLoad(null)
          }}
          selectedValue={teacherPickerLoad ? teacherSelections[makeLoadRowKey(teacherPickerLoad)]?.name : undefined}
          facultyId={selectedFacultyId ?? 0}
          subjectName={teacherPickerLoad?.subjectName ?? ''}
        />
        <CompatibleSeriesPicker
          open={compatiblePickerInput != null}
          input={compatiblePickerInput}
          onClose={() => setCompatiblePickerInput(null)}
          onAttached={() => {
            setCompatiblePickerInput(null)
            setPageDataRefreshVersion((current) => current + 1)
          }}
        />
    </AppShell>
  )
}
