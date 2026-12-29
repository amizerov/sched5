'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { ErrorCloud } from '@/components/InfoCloud'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { useFacultySelection } from '@/lib/useFacultySelection'
import {
  loadAudfondFacultyPreference,
  resolveAudfondFaculty,
  saveAudfondAllFacultiesPreference,
  saveAudfondFacultyPreference
} from '@/lib/audfond-faculty-preference'
import { 
  useReactTable, 
  getCoreRowModel, 
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  ColumnDef,
  flexRender,
  SortingState,
  ColumnFiltersState,
  VisibilityState,
  PaginationState,
  ColumnOrderState
} from '@tanstack/react-table'
import { getBuildings, searchRooms, Building, type RoomSearchResponse } from './actions'
import { getBuildingCreateOptions } from './buildingActions'
import BuildingCreateDialog from './BuildingCreateDialog'
import RoomSearchResults from './RoomSearchResults'
import type { Faculty } from '@/app/groups/actions'

const TABLE_SETTINGS_KEY = 'buildingsTableSettings'

type BuildingsTableSettings = {
  sorting?: SortingState
  columnVisibility?: VisibilityState
  columnOrder?: string[]
  pagination?: PaginationState
}

function loadTableSettings(): BuildingsTableSettings {
  if (typeof window === 'undefined') return {}

  try {
    const raw = window.localStorage.getItem(TABLE_SETTINGS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export default function BuildingsTable() {
  const router = useRouter()
  const savedSettings = typeof window === 'undefined' ? {} : loadTableSettings()
  const [isSettingsReady] = useState(true)
  const [buildings, setBuildings] = useState<Building[]>([])
  const [createCampuses, setCreateCampuses] = useState<Array<{ id: number; name: string }> | null>(null)
  const [isCreateBuildingOpen, setIsCreateBuildingOpen] = useState(false)
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const canSelectAnyFaculty = useFacultySelection()
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<RoomSearchResponse>({ rooms: [], totalRooms: 0, totalBuildings: 0 })
  const [isSearchLoading, setIsSearchLoading] = useState(false)
  const [searchPageIndex, setSearchPageIndex] = useState(0)
  const [searchPageSize, setSearchPageSize] = useState(20)

  useEffect(() => {
    let active = true
    getBuildingCreateOptions()
      .then((campuses) => {
        if (active) setCreateCampuses(campuses)
      })
      .catch(() => {
        if (active) setError('Не удалось проверить доступ к созданию корпусов или загрузить кампусы.')
      })
    return () => { active = false }
  }, [])
  
  // Состояния таблицы
  const [sorting, setSorting] = useState<SortingState>(() => savedSettings.sorting ?? [])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(() => savedSettings.columnVisibility ?? {})
  const [pagination, setPagination] = useState<PaginationState>(() => savedSettings.pagination ?? {
    pageIndex: 0,
    pageSize: 10
  })
  
  // Состояние контекстного меню
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    show: boolean
  }>({ x: 0, y: 0, show: false })

  // Определение колонок
  const columns: ColumnDef<Building>[] = [
    {
      id: 'building_id',
      accessorKey: 'building_id',
      header: 'ID здания',
      cell: ({ getValue }) => (
        <span className="font-semibold text-blue-600">
          {getValue() as number}
        </span>
      ),
      size: 100
    },
    {
      id: 'campus_id',
      accessorKey: 'campus_id',
      header: 'ID кампуса',
      cell: ({ getValue }) => (
        <span className="font-semibold text-green-600">
          {getValue() as number}
        </span>
      ),
      size: 120
    },
    {
      id: 'campus_name',
      accessorKey: 'campus_name',
      header: 'Кампус',
      cell: ({ getValue }) => getValue() || '-',
      size: 150
    },
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Название',
      cell: ({ getValue }) => getValue() || '-',
      size: 200
    },
    {
      id: 'name_short',
      accessorKey: 'name_short', 
      header: 'Короткое название',
      cell: ({ getValue }) => getValue() || '-',
      size: 150
    },
    {
      id: 'address',
      accessorKey: 'address',
      header: 'Адрес',
      cell: ({ getValue }) => getValue() || '-',
      size: 300
    },
    {
      id: 'faculties',
      accessorKey: 'faculties',
      header: 'Факультеты',
      cell: ({ getValue }) => getValue() || '-',
      size: 200
    },
    {
      id: 'room_count',
      accessorKey: 'room_count',
      header: 'Аудиторий',
      cell: ({ getValue }) => (
        <span className="font-semibold text-blue-600">
          {getValue() as number}
        </span>
      ),
      size: 180
    }
  ]

  // Состояние для порядка колонок
  const [columnOrder, setColumnOrder] = useState<string[]>(() => {
    if (Array.isArray(savedSettings.columnOrder) && savedSettings.columnOrder.length) {
      return savedSettings.columnOrder
    }
    return columns.map(col => col.id!)
  })

  // Настройка таблицы
  const table = useReactTable({
    data: buildings,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: setColumnOrder,
    onPaginationChange: setPagination,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      columnOrder,
      pagination
    }
  })

  useEffect(() => {
    setSelectedFaculty(resolveAudfondFaculty(loadFacultyFromSession()))

    const handleScheduleFacultyChanged = () => {
      if (loadAudfondFacultyPreference()) return
      setSelectedFaculty(loadFacultyFromSession())
      setPagination((current) => ({ ...current, pageIndex: 0 }))
      setSearchPageIndex(0)
    }

    window.addEventListener(FACULTY_CHANGED_EVENT, handleScheduleFacultyChanged)
    return () => window.removeEventListener(FACULTY_CHANGED_EVENT, handleScheduleFacultyChanged)
  }, [])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim())
    }, 300)

    return () => window.clearTimeout(timeoutId)
  }, [searchQuery])

  // Загрузка данных
  useEffect(() => {
    const loadBuildings = async () => {
      try {
        setIsLoading(true)
        setError('')
        const buildingsData = await getBuildings(selectedFaculty?.id ?? null)
        setBuildings(buildingsData)
      } catch (err) {
        setError('Ошибка загрузки данных зданий')
        console.error('Error loading buildings:', err)
      } finally {
        setIsLoading(false)
      }
    }

    loadBuildings()
  }, [selectedFaculty?.id])

  useEffect(() => {
    if (!debouncedSearchQuery) {
      setSearchResults({ rooms: [], totalRooms: 0, totalBuildings: 0 })
      setIsSearchLoading(false)
      return
    }

    let isCurrentRequest = true

    const loadSearchResults = async () => {
      try {
        setIsSearchLoading(true)
        setError('')
        const result = await searchRooms(
          debouncedSearchQuery,
          selectedFaculty?.id ?? null,
          searchPageIndex,
          searchPageSize
        )
        if (isCurrentRequest) setSearchResults(result)
      } catch (err) {
        if (isCurrentRequest) {
          setError('Ошибка поиска по аудиторному фонду')
          setSearchResults({ rooms: [], totalRooms: 0, totalBuildings: 0 })
        }
        console.error('Error searching rooms:', err)
      } finally {
        if (isCurrentRequest) setIsSearchLoading(false)
      }
    }

    loadSearchResults()
    return () => {
      isCurrentRequest = false
    }
  }, [debouncedSearchQuery, searchPageIndex, searchPageSize, selectedFaculty?.id])

  const handleFacultySelect = (faculty: Faculty) => {
    const nextFaculty = { id: faculty.Nfirm, name: faculty.Firm_Name }
    saveAudfondFacultyPreference(nextFaculty)
    setSelectedFaculty(nextFaculty)
    setPagination((current) => ({ ...current, pageIndex: 0 }))
    setSearchPageIndex(0)
    setIsFacultyModalOpen(false)
  }

  const handleShowAllBuildings = () => {
    saveAudfondAllFacultiesPreference()
    setSelectedFaculty(null)
    setPagination((current) => ({ ...current, pageIndex: 0 }))
    setSearchPageIndex(0)
  }

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setSearchPageIndex(0)
  }

  const handleBackToBuildings = () => {
    setSearchQuery('')
    setDebouncedSearchQuery('')
    setSearchPageIndex(0)
    setSearchResults({ rooms: [], totalRooms: 0, totalBuildings: 0 })
  }

  // Инициализация порядка колонок
  useEffect(() => {
    if (columnOrder.length === 0 && columns.length > 0) {
      const initialOrder = columns.map(col => col.id as string)
      setColumnOrder(initialOrder)
    }
  }, [columns, columnOrder.length])

  // Загрузка настроек из localStorage при инициализации
  useEffect(() => {
    const savedSettings = localStorage.getItem('buildingsTableSettings')
    console.log('Загруженные настройки:', savedSettings) // Для отладки
    if (savedSettings) {
      try {
        const settings = JSON.parse(savedSettings)
        console.log('Парсированные настройки:', settings) // Для отладки
        if (settings.sorting) setSorting(settings.sorting)
        if (settings.columnVisibility) {
          console.log('Устанавливаем видимость колонок:', settings.columnVisibility)
          setColumnVisibility(settings.columnVisibility)
        }
        if (settings.columnOrder) {
          setColumnOrder(settings.columnOrder)
        } else {
          // Если нет сохраненного порядка, установим дефолтный
          const initialOrder = columns.map(col => col.id as string)
          setColumnOrder(initialOrder)
        }
        if (settings.pagination) setPagination(settings.pagination)
      } catch (error) {
        console.error('Ошибка загрузки настроек таблицы:', error)
        // При ошибке установим дефолтный порядок
        const initialOrder = columns.map(col => col.id as string)
        setColumnOrder(initialOrder)
      }
    } else {
      // Если нет сохраненных настроек, установим дефолтный порядок
      const initialOrder = columns.map(col => col.id as string)
      setColumnOrder(initialOrder)
    }
  }, [])

  // Сохранение настроек в localStorage при изменении
  useEffect(() => {
    // Не сохраняем, если порядок колонок еще не инициализирован
    if (!isSettingsReady || columnOrder.length === 0) return
    
    const settings = {
      sorting,
      columnVisibility,
      columnOrder,
      pagination
    }
    console.log('Сохраняем настройки:', settings) // Для отладки
    window.localStorage.setItem(TABLE_SETTINGS_KEY, JSON.stringify(settings))
  }, [sorting, columnVisibility, columnOrder, pagination, isSettingsReady])

  // Обработчик закрытия контекстного меню
  useEffect(() => {
    const handleClickOutside = () => {
      setContextMenu(prev => ({ ...prev, show: false }))
    }

    if (contextMenu.show) {
      document.addEventListener('click', handleClickOutside)
      return () => document.removeEventListener('click', handleClickOutside)
    }
  }, [contextMenu.show])

  // Обработчик правой кнопки мыши на заголовке
  const handleHeaderRightClick = (e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      show: true
    })
  }

  // Функции для изменения порядка колонок в модальном окне
  const moveColumnUp = (columnId: string) => {
    const currentIndex = columnOrder.indexOf(columnId)
    if (currentIndex > 0) {
      const newOrder = [...columnOrder]
      const temp = newOrder[currentIndex]
      newOrder[currentIndex] = newOrder[currentIndex - 1]
      newOrder[currentIndex - 1] = temp
      setColumnOrder(newOrder)
      localStorage.setItem('buildings-table-column-order', JSON.stringify(newOrder))
    }
  }

  const moveColumnDown = (columnId: string) => {
    const currentIndex = columnOrder.indexOf(columnId)
    if (currentIndex < columnOrder.length - 1) {
      const newOrder = [...columnOrder]
      const temp = newOrder[currentIndex]
      newOrder[currentIndex] = newOrder[currentIndex + 1]
      newOrder[currentIndex + 1] = temp
      setColumnOrder(newOrder)
      localStorage.setItem('buildings-table-column-order', JSON.stringify(newOrder))
    }
  }

  const openBuildingDetails = (buildingId: number) => {
    router.push(`/audfond/${buildingId}`)
  }

  const isSearchMode = Boolean(searchQuery.trim())

  if (isLoading) {
    return (
      <div className="py-12 text-center">
        <div className="text-2xl mb-2">⏳</div>
        <p>Загрузка данных...</p>
      </div>
    )
  }

  return (
    <>
    <ErrorCloud
      isVisible={Boolean(error)}
      message={error}
      onClose={() => setError('')}
    />
    {isCreateBuildingOpen && createCampuses && (
      <BuildingCreateDialog
        campuses={createCampuses}
        onClose={() => setIsCreateBuildingOpen(false)}
        onCreated={(id) => {
          setIsCreateBuildingOpen(false)
          openBuildingDetails(id)
        }}
      />
    )}
    <div className="space-y-4">
      {/* Панель управления */}
      <div className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-4 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold leading-7 text-black">Учебные здания</h1>
            {isSearchMode ? (
              <button
                type="button"
                onClick={handleBackToBuildings}
                className="app-focus-ring inline-flex items-center rounded-md px-0 py-1 text-sm font-medium text-[#475569] transition-colors hover:text-[#020817]"
              >
                Назад
              </button>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {createCampuses && (
              <button
                type="button"
                onClick={() => setIsCreateBuildingOpen(true)}
                className="app-focus-ring inline-flex h-10 items-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d]"
              >
                Добавить корпус
              </button>
            )}
            <button
              type="button"
              onClick={() => canSelectAnyFaculty && setIsFacultyModalOpen(true)}
              disabled={!canSelectAnyFaculty}
              className="app-focus-ring inline-flex h-10 min-w-[260px] max-w-full items-center justify-between rounded-md border border-[#cbd5e1] bg-white px-3 text-left text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[var(--app-accent-hover)] focus:border-[var(--app-focus)]"
            >
              <span className="truncate">{selectedFaculty?.name || 'Все факультеты'}</span>
              <span className="ml-3 text-xs font-bold text-[#a06c00]">Выбрать</span>
            </button>
            <button
              type="button"
              onClick={handleShowAllBuildings}
              disabled={!selectedFaculty}
              className="app-focus-ring inline-flex h-10 items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-3 text-sm font-semibold text-[#0b2b50] shadow-sm transition-colors hover:bg-[var(--app-gold-soft)] disabled:cursor-not-allowed disabled:bg-[#f8fafc] disabled:text-[#94a3b8]"
            >
              Все
            </button>
          </div>
          <input
            type="search"
            value={searchQuery}
            placeholder="Поиск по зданиям и аудиториям..."
            className="ml-auto h-10 w-full max-w-[320px] rounded-md border border-[#cbd5e1] bg-white px-3 text-sm text-[#020817] shadow-sm outline-none transition-colors placeholder:text-[#94a3b8] focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25 sm:w-[320px]"
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {isSearchMode ? (
        isSearchLoading || searchQuery.trim() !== debouncedSearchQuery ? (
          <div className="rounded-lg border border-[#e2e8f0] bg-white px-5 py-10 text-center text-sm text-[#64748b] shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
            Поиск аудиторий…
          </div>
        ) : (
          <RoomSearchResults
            rooms={searchResults.rooms}
            totalRooms={searchResults.totalRooms}
            totalBuildings={searchResults.totalBuildings}
            pageIndex={searchPageIndex}
            pageSize={searchPageSize}
            onPageChange={setSearchPageIndex}
            onPageSizeChange={(value) => {
              setSearchPageSize(value)
              setSearchPageIndex(0)
            }}
          />
        )
      ) : (
      <>
      {/* Таблица */}
      <div className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            {/* Заголовок */}
            <thead className="bg-[#f8fafc]">
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => (
                    <th
                      key={header.id}
                      className="border-b border-r border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569] transition-all hover:bg-[#f1f5f9]"
                      style={{ width: header.getSize() }}
                      onContextMenu={handleHeaderRightClick}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center">
                          {/* Название колонки */}
                          <span className="cursor-default">
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </span>
                        </div>
                        
                        {/* Иконка сортировки - прижата к правому краю */}
                        {header.column.getCanSort() && (
                          <span 
                            className="flex-shrink-0 cursor-pointer font-mono text-sm text-[#64748b] hover:text-[#2f6f9f]"
                            onClick={header.column.getToggleSortingHandler()}
                          >
                            {header.column.getIsSorted() === 'desc' ? '▼' : 
                             header.column.getIsSorted() === 'asc' ? '▲' : '↕'}
                          </span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            
            {/* Тело таблицы */}
            <tbody className="divide-y divide-[#e2e8f0]">
              {table.getRowModel().rows.map((row, index) => (
                <tr 
                  key={row.id}
                  className={`${index % 2 === 0 ? 'bg-white' : 'bg-[#fbfdff]'} cursor-pointer transition-colors hover:bg-[#eaf3fb] focus-within:bg-[#eaf3fb]`}
                  onClick={() => openBuildingDetails(row.original.building_id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openBuildingDetails(row.original.building_id)
                    }
                  }}
                  tabIndex={0}
                  role="link"
                  aria-label={`Открыть здание ${row.original.name || row.original.name_short || row.original.building_id}`}
                >
                  {row.getVisibleCells().map(cell => (
                    <td key={cell.id} className="border-b border-r border-[#eef2f7] px-4 py-3 text-sm text-[#020817]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Пагинация */}
      <div className="rounded-lg border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-white"
            >
              {'<<'}
            </button>
            <button
              onClick={table.previousPage}
              disabled={!table.getCanPreviousPage()}
              className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-white"
            >
              Назад
            </button>
            <span className="text-sm">
              Страница {table.getState().pagination.pageIndex + 1} из {table.getPageCount()}
            </span>
            <button
              onClick={table.nextPage}
              disabled={!table.getCanNextPage()}
              className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-white"
            >
              Далее
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1] disabled:text-white"
            >
              {'>>'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm">Показать:</span>
            <select
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
            >
              {[5, 6, 7, 8, 9, 10, 20, 30, 40, 50].map(pageSize => (
                <option key={pageSize} value={pageSize}>
                  {pageSize}
                </option>
              ))}
            </select>
            <span className="text-sm">записей</span>
          </div>
        </div>
      </div>
      </>
      )}

      {/* Контекстное меню выбора колонок */}
      {!isSearchMode && contextMenu.show && (
        <div
          className="fixed z-50 min-w-64 rounded-lg border border-[#dbe3ee] bg-white py-2 shadow-[0_16px_40px_rgba(15,23,42,0.18)]"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="border-b border-[#e2e8f0] px-3 py-2 text-sm font-semibold text-[#020817]">
            Настройка колонок
          </div>
          
          <div className="max-h-96 overflow-y-auto border-t border-[#e2e8f0]">
            {columnOrder.map((columnId, index) => {
              const column = table.getAllLeafColumns().find(col => col.id === columnId)
              if (!column) return null
              
              return (
                <div
                  key={columnId}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-[#f8fafc]"
                >
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    onChange={() => column.toggleVisibility()}
                    className="rounded text-[#3b7fb3]"
                  />
                  <span className="flex-1 text-sm text-[#475569]">
                    {column.columnDef.header as string}
                  </span>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => moveColumnUp(columnId)}
                      disabled={index === 0}
                      className="w-6 h-4 flex items-center justify-center text-xs text-gray-500 hover:text-gray-700 disabled:text-gray-300 disabled:cursor-not-allowed"
                      title="Переместить вверх"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => moveColumnDown(columnId)}
                      disabled={index === columnOrder.length - 1}
                      className="w-6 h-4 flex items-center justify-center text-xs text-gray-500 hover:text-gray-700 disabled:text-gray-300 disabled:cursor-not-allowed"
                      title="Переместить вниз"
                    >
                      ▼
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
    <FacultyPicker
      isOpen={isFacultyModalOpen}
      onClose={() => setIsFacultyModalOpen(false)}
      onSelect={handleFacultySelect}
      selectedFacName={selectedFaculty?.name || ''}
      allowSelection={canSelectAnyFaculty}
    />
    </>
  )
}
