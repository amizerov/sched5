'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react'

import {
  getUnmatchedSubjects,
  type GetUnmatchedSubjectsResponse,
  type UnmatchedSubjectFaculty,
  type UnmatchedSubjectRow,
  type UnmatchedSubjectSortColumn,
  type UnmatchedSubjectSortDirection
} from './actions'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCSelectedRowClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'

type UnmatchedSubjectsDialogProps = {
  open: boolean
  onClose: () => void
  onSelect: (subjectName: string) => void
}

type DialogSettings = {
  facultyId: number | null
  sortColumn: UnmatchedSubjectSortColumn
  sortDirection: UnmatchedSubjectSortDirection
  pageSize: number
}

const DEFAULT_WINDOW = { x: 120, y: 80, width: 900, height: 640 }
const PAGE_SIZE_OPTIONS = [20, 50, 100]
const SETTINGS_KEY = 'unmatchedSubjectsDialogSettings'
const MAX_CACHE_ENTRIES = 40
const DEFAULT_SETTINGS: DialogSettings = {
  facultyId: null,
  sortColumn: 'faculty',
  sortDirection: 'asc',
  pageSize: 20
}

function sameRow(left: UnmatchedSubjectRow | null, right: UnmatchedSubjectRow): boolean {
  return left?.facultyId === right.facultyId && left.subjectName === right.subjectName
}

function SortMark({
  active,
  direction
}: {
  active: boolean
  direction: UnmatchedSubjectSortDirection
}) {
  if (!active) return <span className="ml-1 text-[#94a3b8]">↕</span>
  return <span className="ml-1 text-[#2f6f9f]">{direction === 'asc' ? '↑' : '↓'}</span>
}

function pageItems(page: number, pageCount: number): Array<number | 'ellipsis'> {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1)
  }

  const pages = new Set([1, pageCount, page - 1, page, page + 1])
  const sorted = Array.from(pages)
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((left, right) => left - right)

  const result: Array<number | 'ellipsis'> = []
  for (const value of sorted) {
    const previous = result[result.length - 1]
    if (typeof previous === 'number' && value - previous > 1) {
      result.push('ellipsis')
    }
    result.push(value)
  }

  return result
}

function isSortColumn(value: unknown): value is UnmatchedSubjectSortColumn {
  return value === 'faculty' || value === 'subject'
}

function isSortDirection(value: unknown): value is UnmatchedSubjectSortDirection {
  return value === 'asc' || value === 'desc'
}

function normalizePageSize(value: unknown): number {
  const parsed = Number(value)
  return PAGE_SIZE_OPTIONS.includes(parsed) ? parsed : DEFAULT_SETTINGS.pageSize
}

function normalizeFacultyId(value: unknown): number | null {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : null
}

function facultyOptionLabel(faculty: UnmatchedSubjectFaculty): string {
  return faculty.shortName ? `${faculty.id} ${faculty.shortName}` : String(faculty.id)
}

function loadDialogSettings(): DialogSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS

  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY)
    if (!raw) return DEFAULT_SETTINGS

    const parsed = JSON.parse(raw) as Partial<DialogSettings>
    return {
      facultyId: normalizeFacultyId(parsed.facultyId),
      sortColumn: isSortColumn(parsed.sortColumn) ? parsed.sortColumn : DEFAULT_SETTINGS.sortColumn,
      sortDirection: isSortDirection(parsed.sortDirection) ? parsed.sortDirection : DEFAULT_SETTINGS.sortDirection,
      pageSize: normalizePageSize(parsed.pageSize)
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function saveDialogSettings(settings: DialogSettings) {
  if (typeof window === 'undefined') return

  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // The dialog remains usable when browser storage is unavailable.
  }
}

function makeCacheKey(args: {
  searchQuery: string
  facultyId: number | null
  sortColumn: UnmatchedSubjectSortColumn
  sortDirection: UnmatchedSubjectSortDirection
  page: number
  pageSize: number
}): string {
  return [
    args.searchQuery,
    args.facultyId ?? 'all',
    args.sortColumn,
    args.sortDirection,
    args.page,
    args.pageSize
  ].join('|')
}

function putCache(
  cache: Map<string, GetUnmatchedSubjectsResponse>,
  key: string,
  value: GetUnmatchedSubjectsResponse
) {
  cache.set(key, value)
  while (cache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value
    if (!oldestKey) break
    cache.delete(oldestKey)
  }
}

export default function UnmatchedSubjectsDialog({
  open,
  onClose,
  onSelect
}: UnmatchedSubjectsDialogProps) {
  const initialSettings = useMemo(() => loadDialogSettings(), [])
  const [searchDraft, setSearchDraft] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [facultyId, setFacultyId] = useState<number | null>(initialSettings.facultyId)
  const [sortColumn, setSortColumn] = useState<UnmatchedSubjectSortColumn>(initialSettings.sortColumn)
  const [sortDirection, setSortDirection] = useState<UnmatchedSubjectSortDirection>(initialSettings.sortDirection)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialSettings.pageSize)
  const [data, setData] = useState<GetUnmatchedSubjectsResponse | null>(null)
  const [selectedRow, setSelectedRow] = useState<UnmatchedSubjectRow | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const requestIdRef = useRef(0)
  const queryCacheRef = useRef(new Map<string, GetUnmatchedSubjectsResponse>())

  const { windowState, windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: DEFAULT_WINDOW,
    minWidth: 700,
    minHeight: 460,
    storageKey: 'unmatchedSubjectsDialog'
  })

  useEffect(() => {
    if (!open) return

    const settings = loadDialogSettings()
    setSearchDraft('')
    setSearchQuery('')
    setFacultyId(settings.facultyId)
    setSortColumn(settings.sortColumn)
    setSortDirection(settings.sortDirection)
    setPage(1)
    setPageSize(settings.pageSize)
    setSelectedRow(null)
    setError('')
  }, [open])

  useEffect(() => {
    saveDialogSettings({
      facultyId,
      sortColumn,
      sortDirection,
      pageSize
    })
  }, [facultyId, pageSize, sortColumn, sortDirection])

  useEffect(() => {
    if (!open) return

    const timeoutId = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim())
      setPage(1)
    }, 300)

    return () => window.clearTimeout(timeoutId)
  }, [open, searchDraft])

  useEffect(() => {
    if (!open) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, open])

  useEffect(() => {
    if (!open) return

    const requestId = ++requestIdRef.current
    const cacheKey = makeCacheKey({ searchQuery, facultyId, sortColumn, sortDirection, page, pageSize })
    const cached = queryCacheRef.current.get(cacheKey)

    if (cached) {
      setLoading(false)
      setError('')
      setData(cached)
      setSelectedRow((current) => (
        current && cached.rows.some((row) => sameRow(current, row))
          ? current
          : null
      ))
      return
    }

    setLoading(true)
    setError('')

    getUnmatchedSubjects({
      search: searchQuery,
      facultyId,
      sortColumn,
      sortDirection,
      page,
      pageSize
    }).then((result) => {
      if (requestId !== requestIdRef.current) return

      if (!result.ok) {
        setError(result.details ? `${result.error} ${result.details}` : result.error)
        setData(null)
        return
      }

      putCache(queryCacheRef.current, cacheKey, result.data)
      setData(result.data)
      setSelectedRow((current) => (
        current && result.data.rows.some((row) => sameRow(current, row))
          ? current
          : null
      ))

      if (result.data.total > 0 && page > result.data.pageCount) {
        setPage(result.data.pageCount)
      }
    }).catch((loadError: unknown) => {
      if (requestId !== requestIdRef.current) return
      setError(loadError instanceof Error ? loadError.message : String(loadError))
      setData(null)
    }).finally(() => {
      if (requestId === requestIdRef.current) setLoading(false)
    })
  }, [facultyId, open, page, pageSize, searchQuery, sortColumn, sortDirection])

  const pages = useMemo(() => pageItems(page, data?.pageCount ?? 1), [data?.pageCount, page])
  const facultyOptions = useMemo<UnmatchedSubjectFaculty[]>(() => {
    const byId = new Map<number, UnmatchedSubjectFaculty>()
    for (const item of data?.faculties ?? []) byId.set(item.id, item)
    if (facultyId && !byId.has(facultyId)) {
      byId.set(facultyId, { id: facultyId, shortName: null })
    }
    return Array.from(byId.values()).sort((left, right) => left.id - right.id)
  }, [data?.faculties, facultyId])

  if (!open) return null

  const rows = data?.rows ?? []
  const pageCount = data?.pageCount ?? 1
  const canSelect = Boolean(selectedRow)

  const changeSort = (column: UnmatchedSubjectSortColumn) => {
    setPage(1)
    if (sortColumn === column) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }

    setSortColumn(column)
    setSortDirection('asc')
  }

  const chooseRow = (row: UnmatchedSubjectRow | null) => {
    if (!row) return
    onSelect(row.subjectName)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0" onClick={onClose} />

      <div
        className={`${oneCWindowClassName} absolute z-10 flex select-none flex-col`}
        style={windowStyle}
        role="dialog"
        aria-modal="true"
        aria-label="Выберите предмет без точного соответствия"
      >
        <div
          className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between`}
          onMouseDown={handleHeaderMouseDown}
        >
          <h3 className="truncate text-base font-semibold text-[#111827]">
            Выберите предмет без точного соответствия
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 cursor-pointer items-center justify-center text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827]"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10 bg-[#f8fafc] text-left text-xs uppercase tracking-wide text-[#475569] shadow-[0_1px_0_#dbe4ee]">
              <tr>
                <th className="w-[230px] border-r border-[#e2e8f0] px-3 py-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => changeSort('faculty')}
                      className="inline-flex cursor-pointer items-center font-semibold hover:text-[#2f6f9f]"
                    >
                      Факультет
                      <SortMark active={sortColumn === 'faculty'} direction={sortDirection} />
                    </button>
                    <select
                      value={facultyId ?? ''}
                      onChange={(event) => {
                        setFacultyId(event.target.value ? Number(event.target.value) : null)
                        setPage(1)
                      }}
                      className="h-7 max-w-[92px] cursor-pointer rounded-sm border border-[#cbd5e1] bg-white px-1 text-xs font-medium normal-case text-[#334155] outline-none focus:border-[#3b82b6] focus:ring-1 focus:ring-[#3b82b6]/25"
                      aria-label="Фильтр по факультету"
                    >
                      <option value="">Все</option>
                      {facultyOptions.map((faculty) => (
                        <option key={faculty.id} value={faculty.id}>{facultyOptionLabel(faculty)}</option>
                      ))}
                    </select>
                  </div>
                </th>
                <th className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => changeSort('subject')}
                      className="inline-flex shrink-0 cursor-pointer items-center font-semibold hover:text-[#2f6f9f]"
                    >
                      Название предмета
                      <SortMark active={sortColumn === 'subject'} direction={sortDirection} />
                    </button>
                    <div className="relative ml-auto w-full max-w-[360px] normal-case">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94a3b8]" aria-hidden="true" />
                      <input
                        id="unmatched-subject-search"
                        type="text"
                        value={searchDraft}
                        onChange={(event) => setSearchDraft(event.target.value)}
                        placeholder="Поиск по названию"
                        className="h-7 w-full rounded-sm border border-[#cbd5e1] bg-white pl-8 pr-2 text-xs font-medium text-[#111827] shadow-sm outline-none placeholder:text-[#94a3b8] focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b]"
                        aria-label="Поиск по названию предмета"
                      />
                    </div>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={2} className="h-44 px-3 py-8 text-center text-sm text-[#64748b]">
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Загрузка...
                    </span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={2} className="h-44 px-6 py-8 text-center text-sm text-rose-700">
                    {error}
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={2} className="h-44 px-6 py-8 text-center text-sm text-[#64748b]">
                    Предметы без точного соответствия не найдены.
                  </td>
                </tr>
              ) : rows.map((row) => {
                const selected = sameRow(selectedRow, row)
                return (
                  <tr
                    key={`${row.facultyId ?? 'none'}-${row.subjectName}`}
                    onClick={() => chooseRow(row)}
                    onFocus={() => setSelectedRow(row)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') chooseRow(row)
                      if (event.key === ' ') {
                        event.preventDefault()
                        setSelectedRow(row)
                      }
                    }}
                    tabIndex={0}
                    title="Клик или Enter - выбрать предмет"
                    className={`cursor-pointer border-t border-[#e2e8f0] transition-colors ${
                      selected ? oneCSelectedRowClassName : 'bg-white hover:bg-[#fff8d9] focus:bg-[#fff8d9]'
                    }`}
                  >
                    <td className="border-r border-[#eef2f7] px-3 py-2 align-top text-[#0b2b50]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="shrink-0 font-semibold tabular-nums">{row.facultyId ?? '—'}</span>
                        {row.facultyShortName ? (
                          <span className="truncate text-xs font-semibold text-[#64748b]">{row.facultyShortName}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 align-top text-[#111827]">
                      {row.subjectName}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className={`${oneCFooterClassName} flex shrink-0 flex-wrap items-center justify-between gap-3 px-3 py-2`}>
          <div className="flex min-w-0 items-center gap-2 text-xs text-[#475569]">
            <span>
              Найдено: <strong className="text-[#111827]">{data?.total ?? 0}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value))
                setPage(1)
              }}
              className="h-7 rounded-sm border border-[#cbd5e1] bg-white px-1 text-xs"
              aria-label="Размер страницы"
            >
              {PAGE_SIZE_OPTIONS.map((value) => (
                <option key={value} value={value}>{value}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1 || loading}
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Предыдущая страница"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            {pages.map((item, index) => (
              item === 'ellipsis' ? (
                <span key={`ellipsis-${index}`} className="px-1 text-xs text-[#94a3b8]">...</span>
              ) : (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPage(item)}
                  disabled={loading}
                  className={`h-7 min-w-7 rounded-sm border px-2 text-xs font-semibold ${
                    item === page
                      ? 'border-[#2f6f9f] bg-[#eaf3fb] text-[#0b2b50]'
                      : 'border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f8fafc]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {item}
                </button>
              )
            ))}
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
              disabled={page >= pageCount || loading}
              className="flex h-7 w-7 items-center justify-center rounded-sm border border-[#cbd5e1] bg-white text-[#475569] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Следующая страница"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded-sm border border-[#cbd5e1] bg-white px-3 text-sm font-semibold text-[#475569] hover:bg-[#f8fafc]"
            >
              Отмена
            </button>
            <button
              type="button"
              onClick={() => chooseRow(selectedRow)}
              disabled={!canSelect}
              className="h-8 rounded-sm bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
            >
              Выбрать
            </button>
          </div>
        </div>

        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
        <div className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-[#94a3b8]">
          {windowState.width}×{windowState.height}
        </div>
      </div>
    </div>
  )
}
