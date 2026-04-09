'use client';

import { useState, useEffect, useRef } from 'react';
import { getTeachers1, getTeachers2, getTeachers3, TeacherDisplay } from '@/lib/teachers';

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
}

interface WindowState { x: number; y: number; width: number; height: number }
const STORAGE_KEY = 'prepodPickerModal'
const DEFAULT_WIN: WindowState = { x: 120, y: 80, width: 580, height: 540 }

interface SectionState {
  teachers: TeacherDisplay[]
  loading: boolean
  loaded: boolean
  open: boolean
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
    <div className="grid grid-cols-[1fr_64px_106px] border-b border-gray-200 bg-gray-50 px-1 shrink-0">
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
          ? 'bg-blue-50 border-blue-500'
          : 'hover:bg-gray-50 border-transparent hover:border-gray-200'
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
        {teacher.lastYear != null ? (
          <span className="text-sm text-gray-600">{teacher.lastYear}</span>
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
          {!state.loading && state.loaded && sorted.length === 0 && (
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

export default function PrepodPicker({
  isOpen,
  onClose,
  onSelect,
  selectedValue,
  facultyId,
  subjectName,
}: PrepodPickerProps) {
  const [win, setWin] = useState<WindowState>(DEFAULT_WIN)
  const [isDragging, setIsDragging] = useState(false)
  const [isResizing, setIsResizing] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [resizeStart, setResizeStart] = useState({ x: 0, y: 0, width: 0, height: 0 })
  const [search, setSearch] = useState('')
  const [customInput, setCustomInput] = useState('')
  const [sortCol, setSortCol] = useState<SortCol>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const [s1, setS1] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: true })
  const [s2, setS2] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: false })
  const [s3, setS3] = useState<SectionState>({ teachers: [], loading: false, loaded: false, open: false })

  const headerRef = useRef<HTMLDivElement>(null)

  const handleSort = (c: SortCol) => {
    if (sortCol === c) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else { setSortCol(c); setSortDir('asc') }
  }

  // Restore window position
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      try { setWin({ ...DEFAULT_WIN, ...JSON.parse(saved) }) } catch {}
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(win))
  }, [win])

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

    getTeachers1(facultyId, subjectName)
      .then((data) => setS1({ teachers: data, loading: false, loaded: true, open: true }))
      .catch(() => setS1({ teachers: [], loading: false, loaded: true, open: true }))
  }, [isOpen, facultyId, subjectName])

  // Drag
  const handleHeaderMouseDown = (e: React.MouseEvent) => {
    if (headerRef.current?.contains(e.target as Node)) {
      setIsDragging(true)
      setDragStart({ x: e.clientX - win.x, y: e.clientY - win.y })
    }
  }

  // Resize
  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.stopPropagation()
    setIsResizing(true)
    setResizeStart({ x: e.clientX, y: e.clientY, width: win.width, height: win.height })
  }

  useEffect(() => {
    if (!isDragging && !isResizing) return
    const onMove = (e: MouseEvent) => {
      if (isDragging) {
        setWin((prev) => ({
          ...prev,
          x: Math.max(0, Math.min(window.innerWidth - prev.width, e.clientX - dragStart.x)),
          y: Math.max(0, Math.min(window.innerHeight - prev.height, e.clientY - dragStart.y)),
        }))
      }
      if (isResizing) {
        setWin((prev) => ({
          ...prev,
          width: Math.max(360, resizeStart.width + (e.clientX - resizeStart.x)),
          height: Math.max(250, resizeStart.height + (e.clientY - resizeStart.y)),
        }))
      }
    }
    const onUp = () => { setIsDragging(false); setIsResizing(false) }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  }, [isDragging, isResizing, dragStart, resizeStart])

  // Escape
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  const handleToggle = (section: 2 | 3) => {
    if (section === 2) {
      if (!s2.open && !s2.loaded) {
        setS2((prev) => ({ ...prev, open: true, loading: true }))
        getTeachers2(facultyId, subjectName)
          .then((data) => setS2({ teachers: data, loading: false, loaded: true, open: true }))
          .catch(() => setS2({ teachers: [], loading: false, loaded: true, open: true }))
      } else {
        setS2((prev) => ({ ...prev, open: !prev.open }))
      }
    } else {
      if (!s3.open && !s3.loaded) {
        setS3((prev) => ({ ...prev, open: true, loading: true }))
        getTeachers3(facultyId, subjectName)
          .then((data) => setS3({ teachers: data, loading: false, loaded: true, open: true }))
          .catch(() => setS3({ teachers: [], loading: false, loaded: true, open: true }))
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
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        className="bg-white rounded-lg shadow-xl border border-gray-200 flex flex-col absolute z-10 select-none"
        style={{ left: win.x, top: win.y, width: win.width, height: win.height, minWidth: 360, minHeight: 250 }}
      >
        {/* Заголовок */}
        <div
          ref={headerRef}
          className="px-4 py-3 bg-gray-100 border-b border-gray-200 rounded-t-lg cursor-move flex justify-between items-center shrink-0"
          onMouseDown={handleHeaderMouseDown}
        >
          <h3 className="text-base font-medium text-gray-800 truncate">
            {subjectName ? `Преподаватели по ${subjectName}` : 'Выберите преподавателя'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-xl font-bold w-6 h-6 flex items-center justify-center cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* Поиск */}
        <div className="px-3 py-2 border-b border-gray-100 shrink-0">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск преподавателя..."
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-blue-400"
          />
        </div>

        {/* Заголовки колонок с сортировкой */}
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
        <div className="border-t border-gray-200 px-3 py-2 shrink-0">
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
            className="w-full border border-gray-200 rounded px-2 py-1.5 text-sm focus:outline-none focus:border-blue-400 text-gray-600"
          />
        </div>

        {/* Ресайз */}
        <div
          className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize"
          onMouseDown={handleResizeMouseDown}
        />
      </div>
    </div>
  )
}

