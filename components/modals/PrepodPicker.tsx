'use client'

import { useEffect, useRef, useState } from 'react'
import { CircleHelp } from 'lucide-react'
import InfoCloud from '@/components/InfoCloud'
import {
  getHistoricalTeachers,
  getTeachers1,
  linkWorkloadTeacher,
  searchTeacherDirectory,
  type TeacherDirectoryEntry,
  type TeacherDisplay,
  type TeacherSearchResolution,
  type TeacherSubjectSuggestion,
} from '@/lib/teachers'
import { teacherDirectoryNameKey, teacherNameWords } from '@/lib/teacher-directory-matching'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCSelectedRowClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome,
} from './windowChrome'
import HelpDocumentDialog from './HelpDocumentDialog'

type SortCol = 'name' | 'years' | 'last'
type SortDir = 'asc' | 'desc'

interface PrepodPickerProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (prepod: string, prepodId?: number) => void
  selectedValue?: string
  facultyId: number
  subjectName: string
  subjectId?: number | null
  classTypeId?: number | null
  academicYearStart?: number | null
  timetableId?: number | null
}

interface WindowState {
  x: number
  y: number
  width: number
  height: number
}

interface SectionState {
  teachers: TeacherDisplay[]
  loading: boolean
  loaded: boolean
  open: boolean
  resolution?: TeacherSearchResolution | null
  suggestions?: TeacherSubjectSuggestion[]
  error?: string | null
}

const STORAGE_KEY = 'prepodPickerModal'
const DEFAULT_WIN: WindowState = { x: 120, y: 80, width: 580, height: 540 }
const SUBJECT_MATCH_NOTICE = 'Дисциплина сопоставлена по точному нормализованному названию.'
const SEMANTIC_MATCH_NOTICE = 'Точное соответствие дисциплины не найдено. Предмет для подбора преподавателей выбран через BGE-M3; проверьте Subject_ID и NFirm.'

const EMPTY_OPEN_SECTION: SectionState = {
  teachers: [],
  loading: false,
  loaded: false,
  open: true,
}

const EMPTY_CLOSED_SECTION: SectionState = {
  teachers: [],
  loading: false,
  loaded: false,
  open: false,
}

function sortTeachers(
  teachers: TeacherDisplay[],
  col: SortCol,
  dir: SortDir,
): TeacherDisplay[] {
  return [...teachers].sort((a, b) => {
    let cmp = 0

    if (col === 'name') cmp = a.fullName.localeCompare(b.fullName, 'ru')
    else if (col === 'years') cmp = (a.years ?? 0) - (b.years ?? 0)
    else cmp = (a.lastYear ?? 0) - (b.lastYear ?? 0)

    return dir === 'asc' ? cmp : -cmp
  })
}

function getSearchInfoMessage(
  resolution?: TeacherSearchResolution | null,
): string | null {
  const messages: string[] = []

  if (resolution?.subjectMatchMethod === 'semantic_bge') {
    messages.push(SEMANTIC_MATCH_NOTICE)
  } else if (resolution?.subjectMatchMethod === 'normalized_name') {
    messages.push(SUBJECT_MATCH_NOTICE)
  }

  return messages.length > 0 ? messages.join('\n') : null
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) {
    return <span className="ml-0.5 text-[10px] text-gray-300">↕</span>
  }

  return (
    <span className="ml-0.5 text-[10px] text-blue-500">
      {dir === 'asc' ? '↑' : '↓'}
    </span>
  )
}

function SortHeader({
  col,
  dir,
  onSort,
}: {
  col: SortCol
  dir: SortDir
  onSort: (col: SortCol) => void
}) {
  const buttonClassName = (buttonCol: SortCol) =>
    `flex items-center py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors hover:text-blue-600 ${
      col === buttonCol ? 'text-blue-600' : 'text-gray-500'
    }`

  return (
    <div className="grid shrink-0 grid-cols-[1fr_64px_106px] border-b border-[#d6dbe2] bg-[#fffdf2] px-1">
      <button
        type="button"
        onClick={() => onSort('name')}
        className={`${buttonClassName('name')} justify-start px-2`}
      >
        ФИО <SortIcon active={col === 'name'} dir={dir} />
      </button>
      <button
        type="button"
        onClick={() => onSort('years')}
        className={`${buttonClassName('years')} justify-center px-1`}
      >
        ВСЕГО <SortIcon active={col === 'years'} dir={dir} />
      </button>
      <button
        type="button"
        onClick={() => onSort('last')}
        className={`${buttonClassName('last')} justify-center px-2`}
      >
        ПОСЛЕДНИЙ <SortIcon active={col === 'last'} dir={dir} />
      </button>
    </div>
  )
}

function TeacherRow({
  teacher,
  isSelected,
  showFacultyInfo,
  classTypeLabel,
  onSelect,
}: {
  teacher: TeacherDisplay
  isSelected: boolean
  showFacultyInfo: boolean
  classTypeLabel: string
  onSelect: () => void
}) {
  const chairLabel = teacher.chairName
    ? /^(кафедра|каф\.)\s/iu.test(teacher.chairName)
      ? teacher.chairName
      : `кафедра ${teacher.chairName}`
    : null
  const positionDetails = [teacher.postName, chairLabel].filter(Boolean).join(' · ')
  const loadDetails = [
    teacher.lastPlanYear && `В плане ${teacher.lastPlanYear}/${teacher.lastPlanYear + 1}`,
    teacher.lastFactYear && `Проводил(а) занятия, ${teacher.lastFactYear}/${teacher.lastFactYear + 1}`,
  ].filter(Boolean).join(' · ')
  const activityLabel = {
    exact: classTypeLabel,
    compatible: 'совместимый вид работы',
    subject_any: 'другой вид работы',
  }[teacher.activityMatch]

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`grid w-full grid-cols-[1fr_64px_106px] items-start border-l-4 text-left transition-colors duration-100 ${
        isSelected
          ? `${oneCSelectedRowClassName} border-[#d8a600]`
          : 'border-transparent hover:border-[#ead27a] hover:bg-[#fff8d9]'
      }`}
    >
      <div className="min-w-0 px-2 py-1.5">
        <div
          className={`truncate text-sm font-semibold leading-tight ${
            isSelected ? 'text-blue-800' : 'text-gray-800'
          }`}
        >
          {teacher.fullName}
        </div>

        {positionDetails && (
          <div className="mt-0.5 text-xs leading-tight text-gray-500">
            {positionDetails}
          </div>
        )}

        <div className="mt-0.5 text-xs font-medium text-blue-700">
          {loadDetails} · {activityLabel}
        </div>

        {showFacultyInfo && teacher.currentFacultyName && (
          <div className="mt-0.5 text-xs leading-tight text-amber-700">
            <span className="font-medium">Факультет: </span>
            {teacher.currentFacultyName}
          </div>
        )}

      </div>

      <div className="flex items-start justify-center px-1 py-1.5 pt-2">
        {teacher.years > 0 ? (
          <span className="text-sm font-medium text-blue-600">
            {teacher.years}&nbsp;
            {teacher.years === 1 ? 'г.' : teacher.years <= 4 ? 'г.' : 'л.'}
          </span>
        ) : (
          <span className="text-sm text-gray-300">—</span>
        )}
      </div>

      <div className="flex items-start justify-center px-2 py-1.5 pt-2">
        {teacher.lastAcademicYear != null || teacher.lastYear != null ? (
          <span className="text-sm text-gray-600">
            {teacher.lastAcademicYear ?? teacher.lastYear}
          </span>
        ) : (
          <span className="text-sm text-gray-300">—</span>
        )}
      </div>
    </button>
  )
}

function SectionBlock({
  title,
  badge,
  state,
  canToggle,
  onToggle,
  showFacultyInfo,
  selectedValue,
  onSelect,
  search,
  sortCol,
  sortDir,
  classTypeLabel,
}: {
  title: string
  badge?: string
  state: SectionState
  canToggle: boolean
  onToggle?: () => void
  showFacultyInfo: boolean
  selectedValue?: string
  onSelect: (teacher: TeacherDisplay) => void
  search: string
  sortCol: SortCol
  sortDir: SortDir
  classTypeLabel: string
}) {
  const normalizedSearch = search.trim().toLowerCase()
  const filteredTeachers = normalizedSearch
    ? state.teachers.filter(
        (teacher) =>
          teacher.fullName.toLowerCase().includes(normalizedSearch) ||
          (teacher.postName ?? '').toLowerCase().includes(normalizedSearch) ||
          (teacher.chairName ?? '').toLowerCase().includes(normalizedSearch) ||
          (teacher.currentFacultyName ?? '').toLowerCase().includes(normalizedSearch),
      )
    : state.teachers

  const sortedTeachers = sortTeachers(filteredTeachers, sortCol, sortDir)

  return (
    <div className="overflow-hidden rounded border border-gray-200">
      <button
        type="button"
        onClick={canToggle ? onToggle : undefined}
        className={`flex w-full items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-600 ${
          canToggle ? 'cursor-pointer hover:bg-gray-100' : 'cursor-default'
        }`}
      >
        <span className="flex-1 text-left">{title}</span>

        {state.loading && (
          <span className="font-normal normal-case text-gray-400">загрузка...</span>
        )}

        {!state.loading && state.loaded && (
          <span className="font-normal normal-case text-gray-400">
            {sortedTeachers.length}
          </span>
        )}

        {badge && !state.loaded && !state.loading && (
          <span className="font-normal italic normal-case text-gray-400">
            {badge}
          </span>
        )}

        {canToggle && (
          <span className="text-gray-400">{state.open ? '▲' : '▼'}</span>
        )}
      </button>

      {state.open && (
        <>
          {state.loading && (
            <div className="px-3 py-3 text-center text-xs text-gray-400">
              Загрузка...
            </div>
          )}

          {!state.loading && state.loaded && state.error && (
            <div
              className="border-t border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800"
              role="alert"
            >
              {state.error}
            </div>
          )}

          {!state.loading &&
            state.loaded &&
            !state.error &&
            sortedTeachers.length === 0 && (
              <div className="px-3 py-3 text-center text-xs text-gray-400">
                Нет данных
              </div>
            )}

          {!state.loading && sortedTeachers.length > 0 && (
            <div className="divide-y divide-gray-100">
              {sortedTeachers.map((teacher) => (
                <TeacherRow
                  key={`${teacher.id}:${teacher.currentFacultyId}`}
                  teacher={teacher}
                  isSelected={selectedValue === teacher.initials}
                  showFacultyInfo={showFacultyInfo}
                  classTypeLabel={classTypeLabel}
                  onSelect={() => onSelect(teacher)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SearchSuggestions({ state }: { state: SectionState }) {
  if (!state.loaded || state.loading) return null

  const suggestions = state.suggestions ?? []
  if (suggestions.length === 0) return null

  return (
    <div className="shrink-0 border-b border-[#d6dbe2] bg-white px-3 py-2">
      <div className="rounded border border-blue-200 bg-blue-50 px-3 py-2">
        <div className="text-xs font-semibold text-blue-900">
          Возможные совпадения — только для проверки, автоматически не выбраны:
        </div>
        <div className="mt-1 space-y-1">
          {suggestions.map((suggestion) => (
            <div
              key={`${suggestion.subjectNfirm}:${suggestion.subjectId}`}
              className="flex items-start justify-between gap-3 text-xs text-blue-900"
            >
              <span className="min-w-0">
                <span className="font-medium">{suggestion.subjectName}</span>
                <span className="ml-1 text-blue-700">
                  ID {suggestion.subjectId}, NFirm {suggestion.subjectNfirm}
                </span>
              </span>
              <span className="shrink-0 text-blue-700">
                {suggestion.similarityPercent}% · {suggestion.teacherCount} преп.
                {suggestion.lastYear ? ` · ${suggestion.lastYear}` : ''}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function PrepodPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  facultyId,
  subjectName,
  subjectId,
  classTypeId,
  academicYearStart,
  timetableId,
}: PrepodPickerProps) {
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } =
    useWindowChrome({
      defaultState: DEFAULT_WIN,
      minWidth: 360,
      minHeight: 250,
      storageKey: STORAGE_KEY,
    })

  const [search, setSearch] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [directory, setDirectory] = useState<{
    query: string
    timetableId?: number | null
    result?: Awaited<ReturnType<typeof searchTeacherDirectory>>
    error?: boolean
  } | null>(null)
  const [sortCol, setSortCol] = useState<SortCol>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [helpOpen, setHelpOpen] = useState(false)
  const [infoMessage, setInfoMessage] = useState('')
  const [linkDraft, setLinkDraft] = useState<{
    teacher: TeacherDirectoryEntry
    prepodId: number | null
  } | null>(null)
  const [linkPending, setLinkPending] = useState(false)
  const [linkError, setLinkError] = useState('')

  const [s1, setS1] = useState<SectionState>(EMPTY_OPEN_SECTION)
  const [s2, setS2] = useState<SectionState>(EMPTY_CLOSED_SECTION)
  const [s3, setS3] = useState<SectionState>(EMPTY_CLOSED_SECTION)
  const [s4, setS4] = useState<SectionState>(EMPTY_CLOSED_SECTION)
  const historyRequestIdRef = useRef(0)
  const resultsRef = useRef<HTMLDivElement>(null)
  const directoryQuery = (customInput || search).trim()
  const directoryReady = directory?.query === directoryQuery && directory.timetableId === timetableId
  const directoryResult = directoryReady ? directory.result : undefined

  useEffect(() => {
    if (!isOpen || !teacherNameWords(directoryQuery).some((word) => word.length >= 2)) return

    if (resultsRef.current) resultsRef.current.scrollTop = 0
    let active = true
    const timer = window.setTimeout(() => {
      searchTeacherDirectory(directoryQuery, timetableId ?? undefined).then((result) => {
        if (active) setDirectory({ query: directoryQuery, timetableId, result })
      }).catch(() => {
        if (active) setDirectory({ query: directoryQuery, timetableId, error: true })
      })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [isOpen, directoryQuery, timetableId])

  useEffect(() => {
    if (!isOpen) {
      setHelpOpen(false)
      setInfoMessage('')
      setSearch('')
      setCustomInput('')
      setDirectory(null)
      setLinkDraft(null)
      setLinkError('')
    }
  }, [isOpen])

  const handleSort = (col: SortCol) => {
    if (sortCol === col) {
      setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortCol(col)
      setSortDir('asc')
    }
  }

  useEffect(() => {
    historyRequestIdRef.current += 1

    if (!isOpen || !facultyId || !subjectName) {
      setSearch('')
      setInfoMessage('')
      return
    }

    let cancelled = false

    setSearch('')
    setCustomInput('')
    setInfoMessage('')
    setS1({ teachers: [], loading: true, loaded: false, open: true })
    setS2({ ...EMPTY_CLOSED_SECTION })
    setS3({ ...EMPTY_CLOSED_SECTION })
    setS4({ ...EMPTY_CLOSED_SECTION })

    getTeachers1(facultyId, subjectName, subjectId, classTypeId, academicYearStart)
      .then((data) => {
        if (cancelled) return

        setS1({
          teachers: data.teachers,
          resolution: data.resolution,
          suggestions: data.suggestions,
          error: data.error,
          loading: false,
          loaded: true,
          open: true,
        })
        setS2({
          teachers: data.otherFacultyTeachers,
          resolution: data.resolution,
          suggestions: [],
          error: data.error,
          loading: false,
          loaded: true,
          open: false,
        })
      })
      .catch((error: unknown) => {
        if (cancelled) return

        setS1({
          teachers: [],
          suggestions: [],
          error:
            error instanceof Error
              ? error.message
              : 'Ошибка загрузки преподавателей',
          loading: false,
          loaded: true,
          open: true,
        })
        const sectionError = error instanceof Error ? error.message : 'Ошибка загрузки преподавателей'
        setS2({ teachers: [], suggestions: [], error: sectionError, loading: false, loaded: true, open: false })
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, facultyId, subjectName, subjectId, classTypeId, academicYearStart])

  const searchInfoMessage = s1.loaded
    ? getSearchInfoMessage(s1.resolution)
    : null

  useEffect(() => {
    if (!isOpen || !searchInfoMessage) return
    setInfoMessage(searchInfoMessage)
  }, [isOpen, searchInfoMessage])

  useEffect(() => {
    if (!isOpen || helpOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [helpOpen, isOpen, onClose])

  const handleToggleHistory = (section: 3 | 4) => {
    const state = section === 3 ? s3 : s4
    const setState = section === 3 ? setS3 : setS4

    if (state.open) {
      setState((current) => ({ ...current, open: false }))
      return
    }

    if (state.loaded || state.loading) {
      setState((current) => ({ ...current, open: true }))
      return
    }

    setS3({ ...EMPTY_CLOSED_SECTION, loading: true, open: section === 3 })
    setS4({ ...EMPTY_CLOSED_SECTION, loading: true, open: section === 4 })
    const requestId = ++historyRequestIdRef.current
    const semanticTeacherSubject = s1.resolution?.subjectMatchMethod === 'semantic_bge'
      ? s1.teachers.find((teacher) => teacher.subjectId != null && teacher.subjectOwnerNfirm != null)
      : null
    const nagruzkaSubject = semanticTeacherSubject?.subjectId != null && semanticTeacherSubject.subjectOwnerNfirm != null
      ? {
          subjectId: semanticTeacherSubject.subjectId,
          subjectNfirm: semanticTeacherSubject.subjectOwnerNfirm,
        }
      : null

    getHistoricalTeachers(facultyId, subjectName, subjectId, classTypeId, academicYearStart, nagruzkaSubject)
      .then((data) => {
        if (historyRequestIdRef.current !== requestId) return

        const yearsByTeacherId = new Map<string, number>()
        for (const teacher of [
          ...data.teachers,
          ...data.otherFacultyTeachers,
          ...data.historicalTeachers,
          ...data.historicalOtherFacultyTeachers,
        ]) {
          const key = `${teacher.id}:${teacher.currentFacultyId}`
          yearsByTeacherId.set(key, Math.max(yearsByTeacherId.get(key) ?? 0, teacher.years))
        }
        const alignYears = (teacher: TeacherDisplay): TeacherDisplay => ({
          ...teacher,
          years: yearsByTeacherId.get(`${teacher.id}:${teacher.currentFacultyId}`) ?? teacher.years,
        })

        setS1((current) => ({
          ...current,
          teachers: current.teachers.map(alignYears),
        }))
        setS2((current) => ({
          ...current,
          teachers: current.teachers.map(alignYears),
        }))
        setS3((current) => ({
          teachers: data.historicalTeachers.map(alignYears),
          resolution: data.resolution,
          suggestions: [],
          error: data.error,
          loading: false,
          loaded: true,
          open: current.open,
        }))
        setS4((current) => ({
          teachers: data.historicalOtherFacultyTeachers.map(alignYears),
          resolution: data.resolution,
          suggestions: [],
          error: data.error,
          loading: false,
          loaded: true,
          open: current.open,
        }))
      })
      .catch((error: unknown) => {
        if (historyRequestIdRef.current !== requestId) return
        const sectionError = error instanceof Error ? error.message : 'Ошибка загрузки истории преподавания'
        setS3((current) => ({
          teachers: [],
          suggestions: [],
          error: sectionError,
          loading: false,
          loaded: true,
          open: current.open,
        }))
        setS4((current) => ({
          teachers: [],
          suggestions: [],
          error: sectionError,
          loading: false,
          loaded: true,
          open: current.open,
        }))
      })
  }

  const handleSelect = (teacher: TeacherDisplay) => {
    setCustomInput('')
    setSearch(teacher.fullName)
    if (resultsRef.current) resultsRef.current.scrollTop = 0
  }

  const matchingScheduleTeachers = (name: string) => {
    const key = teacherDirectoryNameKey(name)
    return directoryResult?.schedule.filter((teacher) => teacherDirectoryNameKey(teacher.fullName) === key) ?? []
  }
  const canUseManualName = directoryReady && customInput.trim() && !matchingScheduleTeachers(customInput).length

  const saveLink = async () => {
    if (!linkDraft || !timetableId || linkPending) return
    const { teacher, prepodId } = linkDraft
    if (teacher.departmentId == null) return
    const localTeacher = matchingScheduleTeachers(teacher.fullName).find((candidate) => candidate.id === prepodId)
    if (!localTeacher) return
    setLinkPending(true)
    setLinkError('')
    try {
      const result = await linkWorkloadTeacher({
        timetableId,
        facultyNfirm: facultyId,
        prepodId: localTeacher.id,
        workloadTeacherId: teacher.id,
        workloadDepartmentId: teacher.departmentId,
      })
      if (!result.success) {
        setLinkError(result.message)
        return
      }
      setDirectory((current) => current?.result && current.timetableId === timetableId ? {
        ...current,
        result: {
          ...current.result,
          workload: current.result.workload.map((entry) => entry.id === teacher.id && entry.departmentId === teacher.departmentId
            ? { ...entry, linkedTeacher: { id: localTeacher.id, fullName: localTeacher.fullName } }
            : entry),
        },
      } : current)
      setLinkDraft(null)
    } catch {
      setLinkError('Не удалось сохранить связь. Повторите попытку.')
    } finally {
      setLinkPending(false)
    }
  }

  if (!isOpen) return null

  const classTypeLabel = classTypeId === 1
    ? 'лекции'
    : classTypeId === 2
      ? 'семинары'
      : classTypeId === 3
        ? 'лабораторные работы'
        : classTypeId === 4
          ? 'практические занятия'
          : classTypeId === 5
            ? 'зачёты и экзамены'
            : 'вид работы'
  return (
    <>
      <InfoCloud
        isVisible={Boolean(infoMessage)}
        message={infoMessage}
        type="info"
        onClose={() => setInfoMessage('')}
        autoClose
        autoCloseDelay={10_000}
      />

      <div className="fixed inset-0 z-50">
        <div className="absolute inset-0" onClick={onClose} />

        <div
          className={`${oneCWindowClassName} absolute z-10 flex select-none flex-col`}
          style={windowStyle}
        >
          <div
            className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between`}
            onMouseDown={handleHeaderMouseDown}
          >
            <h3 className="truncate text-base font-semibold text-[#111827]">
              {subjectName
                ? `Преподаватели по ${subjectName}`
                : 'Выберите преподавателя'}
            </h3>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={() => setHelpOpen(true)}
                aria-label="Открыть справку по поиску преподавателей"
                title="Как подбираются преподаватели"
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#2f6f9f] hover:bg-[#e9f3fa] hover:text-[#0b2b50] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]"
              >
                <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={onClose}
                aria-label="Закрыть выбор преподавателей"
                className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
              >
                ×
              </button>
            </div>
          </div>

          <div className="shrink-0 border-b border-[#d6dbe2] bg-[#fffdf2] px-3 py-2">
            <input
              type="text"
              value={search}
              onChange={(event) => {
                setCustomInput('')
                setSearch(event.target.value)
              }}
              aria-label="Поиск преподавателя по всем факультетам"
              placeholder="Фамилия или ФИО преподавателя"
              className="w-full rounded-sm border border-[#aeb8c4] px-3 py-1.5 text-sm focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
            />
          </div>

          <SearchSuggestions state={s1} />
          <SortHeader col={sortCol} dir={sortDir} onSort={handleSort} />

          <div ref={resultsRef} className="flex-1 space-y-2 overflow-y-auto px-2 py-2">
            {teacherNameWords(directoryQuery).some((word) => word.length >= 2) && (
              <section className="rounded border border-[#d6dbe2] bg-white" aria-label="Поиск по справочникам">
                <h4 className="bg-gray-50 px-3 py-2 text-sm font-medium">Поиск по справочникам</h4>
                {!directoryReady && <p className="px-3 py-2 text-sm text-gray-600" role="status">Поиск…</p>}
                {directoryReady && directory.error && (
                  <p className="px-3 py-2 text-sm text-red-700" role="alert">Не удалось загрузить справочники</p>
                )}
                {directoryResult && !directoryResult.schedule.length && !directoryResult.workload.length && (
                  <p className="px-3 py-2 text-sm text-gray-600" role="status">Совпадений по ФИО нет</p>
                )}
                {directoryResult?.schedule.map((teacher) => (
                  <button
                    key={teacher.id}
                    type="button"
                    onClick={() => onSelect(teacher.fullName, teacher.id)}
                    className="block w-full border-t border-gray-100 px-3 py-2 text-left hover:bg-[#fff8d9]"
                  >
                    <span className="block text-sm font-semibold">{teacher.fullName}</span>
                    <span className="block text-xs text-gray-600">Расписание · №{teacher.id}</span>
                  </button>
                ))}
                {directoryResult?.workload.map((teacher) => {
                  const candidates = matchingScheduleTeachers(teacher.fullName)
                  const linked = teacher.linkedTeacher
                  const canLink = Boolean(directoryResult.canLink && teacher.departmentId && candidates.length)
                  const isLinkOpen = linkDraft?.teacher.id === teacher.id && linkDraft.teacher.departmentId === teacher.departmentId
                  return (
                    <div key={`${teacher.id}:${teacher.departmentId}`} className="border-t border-gray-100 px-3 py-2">
                      <span className="block text-sm font-semibold">{teacher.fullName}</span>
                      <span className="block text-xs text-gray-600">
                        База нагрузки{teacher.departmentName ? ` · ${teacher.departmentName}` : ''} · №{teacher.id}
                      </span>
                      {linked ? (
                        <button type="button" className="mt-1 text-xs text-blue-800 underline" onClick={() => onSelect(linked.fullName, linked.id)}>
                          Выбрать связанную запись расписания №{linked.id}
                        </button>
                      ) : isLinkOpen ? (
                        <div className="mt-2 space-y-2 rounded bg-[#f4f6f8] p-2 text-sm">
                          <label className="block">
                            Запись расписания
                            <select
                              className="mt-1 block w-full rounded border border-[#aeb8c4] bg-white px-2 py-1"
                              disabled={linkPending}
                              value={linkDraft.prepodId ?? ''}
                              onChange={(event) => setLinkDraft({ teacher, prepodId: Number(event.target.value) || null })}
                            >
                              <option value="">Выберите запись</option>
                              {candidates.map((candidate) => (
                                <option key={candidate.id} value={candidate.id}>{candidate.fullName} · №{candidate.id}</option>
                              ))}
                            </select>
                          </label>
                          {linkError && <p className="text-xs text-red-700" role="alert">{linkError}</p>}
                          <div className="flex items-center gap-3">
                            <button type="button" disabled={linkPending || !linkDraft.prepodId} onClick={saveLink} className="rounded border border-[#d8a600] bg-[#fff4bf] px-2 py-1 disabled:opacity-50">
                              {linkPending ? 'Сохраняем…' : 'Подтвердить связь'}
                            </button>
                            <button type="button" disabled={linkPending} onClick={() => setLinkDraft(null)} className="text-gray-700 underline">Отмена</button>
                          </div>
                        </div>
                      ) : canLink ? (
                        <button type="button" disabled={linkPending} className="mt-1 text-xs text-blue-800 underline" onClick={() => {
                          setLinkError('')
                          setLinkDraft({ teacher, prepodId: candidates.length === 1 ? candidates[0].id : null })
                        }}>
                          Связать с записью расписания
                        </button>
                      ) : candidates.length ? (
                        <span className="mt-1 block text-xs text-gray-600">Выберите запись расписания выше</span>
                      ) : (
                        <button type="button" className="mt-1 text-xs text-blue-800 underline" onClick={() => onSelect(teacher.fullName)}>Подставить ФИО</button>
                      )}
                    </div>
                  )
                })}
              </section>
            )}
            <SectionBlock
              title="В этом году · с этого факультета"
              state={s1}
              canToggle={false}
              showFacultyInfo
              selectedValue={selectedValue}
              onSelect={handleSelect}
              search={search}
              sortCol={sortCol}
              sortDir={sortDir}
              classTypeLabel={classTypeLabel}
            />

            <SectionBlock
              title="В этом году · с другого факультета"
              state={s2}
              canToggle
              onToggle={() => setS2((current) => ({ ...current, open: !current.open }))}
              showFacultyInfo
              selectedValue={selectedValue}
              onSelect={handleSelect}
              search={search}
              sortCol={sortCol}
              sortDir={sortDir}
              classTypeLabel={classTypeLabel}
            />

            <SectionBlock
              title="План и факт прошлых лет · с этого факультета"
              state={s3}
              canToggle
              badge="нажмите для загрузки"
              onToggle={() => handleToggleHistory(3)}
              showFacultyInfo
              selectedValue={selectedValue}
              onSelect={handleSelect}
              search={search}
              sortCol={sortCol}
              sortDir={sortDir}
              classTypeLabel={classTypeLabel}
            />

            <SectionBlock
              title="План и факт прошлых лет · с другого факультета"
              state={s4}
              canToggle
              badge="нажмите для загрузки"
              onToggle={() => handleToggleHistory(4)}
              showFacultyInfo
              selectedValue={selectedValue}
              onSelect={handleSelect}
              search={search}
              sortCol={sortCol}
              sortDir={sortDir}
              classTypeLabel={classTypeLabel}
            />
          </div>

          <div className={`${oneCFooterClassName} flex shrink-0 items-center gap-2 px-3 py-2`}>
            <input
              type="text"
              value={customInput}
              onChange={(event) => {
                setSearch('')
                setCustomInput(event.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault()
              }}
              aria-label="Ручной ввод ФИО преподавателя"
              placeholder="Ручной ввод ФИО"
              className="min-w-0 flex-1 rounded-sm border border-[#cbd5e1] px-2 py-1.5 text-sm text-gray-600 focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
            />
            {canUseManualName && (
              <button
                type="button"
                onClick={() => onSelect(customInput.trim())}
                className="shrink-0 rounded border border-[#cbd5e1] px-2 py-1.5 text-sm hover:bg-[#fff8d9]"
              >
                Добавить по ФИО
              </button>
            )}
          </div>

          <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
        </div>
      </div>

      <HelpDocumentDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Как подбираются преподаватели"
        summary="Порядок поиска, исторические данные, резервные режимы и фактические SQL-запросы"
        slug="teacher-picker"
        frameTitle="Справка по поиску преподавателей"
      />
    </>
  )
}
