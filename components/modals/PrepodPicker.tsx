'use client';

import { useEffect, useState } from 'react';
import { CircleHelp } from 'lucide-react'
import {
  getTeachers1,
  getTeachers2,
  getTeachers3,
  type TeacherDisplay,
  type TeacherSearchResolution,
  type TeacherSubjectSuggestion,
} from '@/lib/teachers';
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCSelectedRowClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from './windowChrome';
import { ModalNotice, useModalNotice } from './ModalNotice'
import HelpDocumentDialog from './HelpDocumentDialog'
import InfoCloud from '@/components/InfoCloud'

// ─── Types ─────────────────────────────────────────────────────────────────────
type SortCol = 'name' | 'years' | 'last'
type SortDir = 'asc' | 'desc'

function sortTeachers(teachers: TeacherDisplay[], col: SortCol, dir: SortDir): TeacherDisplay[] {
  return [...teachers].sort((a, b) => {
    let cmp = 0
    if (col === 'name') cmp = a.fullName.localeCompare(b.fullName, 'ru')
    else if (col === 'years') cmp = (a.years ?? 0) - (b.years ?? 0)
    else if (col === 'last') cmp = (a.lastYear ?? 0) - (b.lastYear ?? 0)
    return dir === 'asc' ? cmp : -cmp
  })
}

interface PrepodPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (prepod: string, prepodId?: number) => void;
  selectedValue?: string;
  facultyId: number;
  subjectName: string;
  subjectId?: number | null;
  classTypeId?: number | null;
}

interface WindowState { x: number; y: number; width: number; height: number }
const STORAGE_KEY = 'prepodPickerModal'
const DEFAULT_WIN: WindowState = { x: 120, y: 80, width: 580, height: 540 }

interface SectionState {
  teachers: TeacherDisplay[]
  loading: boolean
  loaded: boolean
  open: boolean
  resolution?: TeacherSearchResolution | null
  suggestions?: TeacherSubjectSuggestion[]
  error?: string | null
}

function getActivityMatchNotice(resolution?: TeacherSearchResolution | null): string | null {
  if (resolution?.activityMatch === 'compatible') {
    return 'Для точного типа занятия история не найдена. Показаны преподаватели, которые вели этот предмет как практическое занятие.'
  }

  if (resolution?.activityMatch === 'subject_any') {
    return 'Для точного и совместимого типа занятия история не найдена. Показаны преподаватели, которые вели этот предмет с другими видами занятий.'
  }

  return null
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) return <span className="ml-0.5 text-gray-300 text-[10px]">↕</span>
  return <span className="ml-0.5 text-blue-500 text-[10px]">{dir === 'asc' ? '↑' : '↓'}</span>
}

function SortHeader({
  col,
  dir,
  onSort,
}: {
  col: SortCol
  dir: SortDir
  onSort: (c: SortCol) => void
}) {
  const btnCls = (c: SortCol) =>
    `flex items-center text-xs font-semibold uppercase tracking-wide py-1.5 hover:text-blue-600 transition-colors ${
      col === c ? 'text-blue-600' : 'text-gray-500'
    }`
  return (
    <div className="grid grid-cols-[1fr_64px_106px] shrink-0 border-b border-[#d6dbe2] bg-[#fffdf2] px-1">
      <button type="button" onClick={() => onSort('name')} className={`${btnCls('name')} px-2 justify-start`}>
        ФИО <SortIcon active={col === 'name'} dir={dir} />
      </button>
      <button type="button" onClick={() => onSort('years')} className={`${btnCls('years')} px-1 justify-center`}>
        ВСЕГО <SortIcon active={col === 'years'} dir={dir} />
      </button>
      <button type="button" onClick={() => onSort('last')} className={`${btnCls('last')} px-2 justify-center`}>
        ПОСЛЕДНИЙ <SortIcon active={col === 'last'} dir={dir} />
      </button>
    </div>
  )
}

function TeacherRow({
  teacher,
  isSelected,
  showFacultyInfo,
  onSelect,
}: {
  teacher: TeacherDisplay
  isSelected: boolean
  showFacultyInfo: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left grid grid-cols-[1fr_64px_106px] items-start border-l-4 transition-colors duration-100 ${
        isSelected
          ? `${oneCSelectedRowClassName} border-[#d8a600]`
          : 'border-transparent hover:border-[#ead27a] hover:bg-[#fff8d9]'
      }`}
    >
      {/* Колонка ФИО + должность */}
      <div className="px-2 py-1.5 min-w-0">
        <div className={`text-sm font-semibold leading-tight truncate ${isSelected ? 'text-blue-800' : 'text-gray-800'}`}>
          {teacher.fullName}
        </div>
        {teacher.postName && (
          <div className="text-xs text-gray-500 mt-0.5 leading-tight">{teacher.postName}</div>
        )}
        {showFacultyInfo && teacher.currentFacultyName && (
          <div className="text-xs text-amber-700 mt-0.5 leading-tight">
            <span className="font-medium">Числится: </span>{teacher.currentFacultyName}
          </div>
        )}
        {showFacultyInfo && teacher.lastSubjectFacultyName && (
          <div className="text-xs text-gray-400 mt-0.5 leading-tight">
            <span className="font-medium">Вёл: </span>{teacher.lastSubjectFacultyName}
          </div>
        )}
      </div>
      {/* Колонка ВСЕГО */}
      <div className="px-1 py-1.5 flex items-start justify-center pt-2">
        {teacher.years > 0 ? (
          <span className="text-sm font-medium text-blue-600">
            {teacher.years} {teacher.years === 1 ? 'г.' : teacher.years <= 4 ? 'г.' : 'л.'}
          </span>
        ) : (
          <span className="text-sm text-gray-300">—</span>
        )}
      </div>
      {/* Колонка Последний раз */}
      <div className="px-2 py-1.5 flex items-start justify-center pt-2">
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
}: {
  title: string
  badge?: string
  state: SectionState
  canToggle: boolean
  onToggle?: () => void
  showFacultyInfo: boolean
  selectedValue?: string
  onSelect: (t: TeacherDisplay) => void
  search: string
  sortCol: SortCol
  sortDir: SortDir
}) {
  const filtered = search
    ? state.teachers.filter(
        (t) =>
          t.fullName.toLowerCase().includes(search.toLowerCase()) ||
          (t.postName ?? '').toLowerCase().includes(search.toLowerCase()),
      )
    : state.teachers

  const sorted = sortTeachers(filtered, sortCol, sortDir)

  return (
    <div className="rounded border border-gray-200 overflow-hidden">
      <button
        type="button"
        onClick={canToggle ? onToggle : undefined}
        className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-gray-600 uppercase tracking-wide bg-gray-50 border-b border-gray-200 ${
          canToggle ? 'hover:bg-gray-100 cursor-pointer' : 'cursor-default'
        }`}
      >
        <span className="flex-1 text-left">{title}</span>
        {state.loading && (
          <span className="text-gray-400 normal-case font-normal">загрузка...</span>
        )}
        {!state.loading && state.loaded && (
          <span className="text-gray-400 normal-case font-normal">{sorted.length}</span>
        )}
        {badge && !state.loaded && !state.loading && (
          <span className="text-gray-400 normal-case font-normal italic">{badge}</span>
        )}
        {canToggle && (
          <span className="text-gray-400">{state.open ? '▲' : '▼'}</span>
        )}
      </button>

      {state.open && (
        <>
          {state.loading && (
            <div className="text-xs text-gray-400 px-3 py-3 text-center">Загрузка...</div>
          )}
          {!state.loading && state.loaded && state.error && (
            <div className="border-t border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800" role="alert">
              {state.error}
            </div>
          )}
          {!state.loading && state.loaded && !state.error && sorted.length === 0 && (
            <div className="text-xs text-gray-400 px-3 py-3 text-center">Нет данных</div>
          )}
          {!state.loading && sorted.length > 0 && (
            <div className="divide-y divide-gray-100">
              {sorted.map((t) => (
                <TeacherRow
                  key={t.id}
                  teacher={t}
                  isSelected={selectedValue === t.initials}
                  showFacultyInfo={showFacultyInfo}
                  onSelect={() => onSelect(t)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function SearchDiagnostics({ state }: { state: SectionState }) {
  if (!state.loaded || state.loading) return null

  const notices: string[] = []
  if (
    state.resolution?.subjectMatchMethod
    && state.resolution.subjectMatchMethod !== 'subject_new_id'
  ) {
    notices.push('Дисциплина сопоставлена по точному нормализованному названию.')
  }

  const suggestions = state.suggestions ?? []
  if (notices.length === 0 && suggestions.length === 0) return null

  return (
    <div className="shrink-0 space-y-2 border-b border-[#d6dbe2] bg-white px-3 py-2">
      {notices.map((notice) => (
        <div
          key={notice}
          className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900"
        >
          {notice}
        </div>
      ))}

      {suggestions.length > 0 && (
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
      )}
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
}: PrepodPickerProps) {
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: DEFAULT_WIN,
    minWidth: 360,
    minHeight: 250,
    storageKey: STORAGE_KEY
  })
  const [search, setSearch] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [sortCol, setSortCol] = useState<SortCol>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [helpOpen, setHelpOpen] = useState(false)
  const {
    notice,
    showNotice,
    dismissNotice,
  } = useModalNotice()

  const [s1, setS1] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: true })
  const [s2, setS2] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: false })
  const [s3, setS3] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: false })

  useEffect(() => {
    if (!isOpen) setHelpOpen(false)
  }, [isOpen])

  const handleSort = (c: SortCol) => {
    if (sortCol === c) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortCol(c); setSortDir('asc') }
  }

  // Load section 1 on open
  useEffect(() => {
    if (!isOpen || !facultyId || !subjectName) {
      setSearch('')
      return
    }
    setSearch('')
    setCustomInput('')
    setS1({ teachers: [], loading: true, loaded: false, open: true })
    setS2({ teachers: [], loading: false, loaded: false, open: false })
    setS3({ teachers: [], loading: false, loaded: false, open: false })

    getTeachers1(facultyId, subjectName, subjectId, classTypeId)
      .then((data) => setS1({
        teachers: data.teachers,
        resolution: data.resolution,
        suggestions: data.suggestions,
        error: data.error,
        loading: false,
        loaded: true,
        open: true,
      }))
      .catch((error) => setS1({
        teachers: [],
        suggestions: [],
        error: error instanceof Error ? error.message : 'Ошибка загрузки преподавателей',
        loading: false,
        loaded: true,
        open: true,
      }))
  }, [isOpen, facultyId, subjectName, subjectId, classTypeId])

  // Escape
  useEffect(() => {
    if (!isOpen || helpOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [helpOpen, isOpen, onClose])

  const activityMatchNotice = getActivityMatchNotice(s1.resolution)

  useEffect(() => {
    if (!isOpen || !activityMatchNotice) {
      dismissNotice()
      return
    }

    showNotice({
      message: activityMatchNotice,
      variant: 'warning',
      autoHideMs: 10_000,
    })
  }, [isOpen, activityMatchNotice, dismissNotice, showNotice])

  const handleToggle = (section: 2 | 3) => {
    if (section === 2) {
      if (!s2.open && !s2.loaded) {
        setS2((prev) => ({ ...prev, open: true, loading: true }))
        getTeachers2(facultyId, subjectName, subjectId, classTypeId)
          .then((data) => setS2({
            teachers: data.teachers,
            resolution: data.resolution,
            suggestions: data.suggestions,
            error: data.error,
            loading: false,
            loaded: true,
            open: true,
          }))
          .catch((error) => setS2({
            teachers: [],
            suggestions: [],
            error: error instanceof Error ? error.message : 'Ошибка загрузки преподавателей',
            loading: false,
            loaded: true,
            open: true,
          }))
      } else {
        setS2((prev) => ({ ...prev, open: !prev.open }))
      }
    } else {
      if (!s3.open && !s3.loaded) {
        setS3((prev) => ({ ...prev, open: true, loading: true }))
        getTeachers3(facultyId, subjectName, subjectId, classTypeId)
          .then((data) => setS3({
            teachers: data.teachers,
            resolution: data.resolution,
            suggestions: data.suggestions,
            error: data.error,
            loading: false,
            loaded: true,
            open: true,
          }))
          .catch((error) => setS3({
            teachers: [],
            suggestions: [],
            error: error instanceof Error ? error.message : 'Ошибка загрузки преподавателей',
            loading: false,
            loaded: true,
            open: true,
          }))
      } else {
        setS3((prev) => ({ ...prev, open: !prev.open }))
      }
    }
  }

  const handleSelect = (t: TeacherDisplay) => {
    onSelect(t.initials, t.id)
  }

  if (!isOpen) return null

  const s1Empty = s1.loaded && s1.teachers.length === 0
  const showExtra = s1Empty

  return (
    <>
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        className={`${oneCWindowClassName} absolute z-10 flex flex-col select-none`}
        style={windowStyle}
      >
        {/* Заголовок */}
        <div
          className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between`}
          onMouseDown={handleHeaderMouseDown}
        >
          <h3 className="truncate text-base font-semibold text-[#111827]">
            {subjectName ? `Преподаватели по ${subjectName}` : 'Выберите преподавателя'}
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

        <ModalNotice notice={notice} onDismiss={dismissNotice} />

        {/* Поиск */}
        <div className="shrink-0 border-b border-[#d6dbe2] bg-[#fffdf2] px-3 py-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск преподавателя..."
            className="w-full rounded-sm border border-[#aeb8c4] px-3 py-1.5 text-sm focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
          />
        </div>

        {/* Заголовки колонок с сортировкой */}
        <SearchDiagnostics state={s1} />
        <SortHeader col={sortCol} dir={sortDir} onSort={handleSort} />

        {/* Секции */}
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-2">
          <SectionBlock
            title="На факультете"
            state={s1}
            canToggle={false}
            showFacultyInfo={false}
            selectedValue={selectedValue}
            onSelect={handleSelect}
            search={search}
            sortCol={sortCol}
            sortDir={sortDir}
          />

          {showExtra && (
            <>
              <SectionBlock
                title="Вели предмет на этом факультете"
                badge="нажмите для загрузки"
                state={s2}
                canToggle={true}
                onToggle={() => handleToggle(2)}
                showFacultyInfo={true}
                selectedValue={selectedValue}
                onSelect={handleSelect}
                search={search}
                sortCol={sortCol}
                sortDir={sortDir}
              />
              <SectionBlock
                title="Другие преподаватели"
                badge="нажмите для загрузки"
                state={s3}
                canToggle={true}
                onToggle={() => handleToggle(3)}
                showFacultyInfo={true}
                selectedValue={selectedValue}
                onSelect={handleSelect}
                search={search}
                sortCol={sortCol}
                sortDir={sortDir}
              />
            </>
          )}
        </div>

        {/* Ручной ввод */}
        <div className={`${oneCFooterClassName} shrink-0 px-3 py-2`}>
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && customInput.trim()) {
                onSelect(customInput.trim())
                setCustomInput('')
              }
            }}
            placeholder="Или введите ФИО преподавателя (Enter)"
            className="w-full rounded-sm border border-[#cbd5e1] px-2 py-1.5 text-sm text-gray-600 focus:border-[#d8a600] focus:outline-none focus:ring-1 focus:ring-[#f3d36b]"
          />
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

