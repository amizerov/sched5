'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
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
import { getBuildings, Building } from './actions'

export default function BuildingsTable() {
  const router = useRouter()
  const [buildings, setBuildings] = useState<Building[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string>('')
  
  // Состояния таблицы
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
  const [pagination, setPagination] = useState<PaginationState>({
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
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('buildings-table-column-order')
      return saved ? JSON.parse(saved) : columns.map(col => col.id!)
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

  // Загрузка данных
  useEffect(() => {
    const loadBuildings = async () => {
      try {
        setIsLoading(true)
        setError('')
        const buildingsData = await getBuildings()
        setBuildings(buildingsData)
      } catch (err) {
        setError('Ошибка загрузки данных зданий')
        console.error('Error loading buildings:', err)
      } finally {
        setIsLoading(false)
      }
    }

    loadBuildings()
  }, [])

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
    if (columnOrder.length === 0) return
    
    const settings = {
      sorting,
      columnVisibility,
      columnOrder,
      pagination
    }
    console.log('Сохраняем настройки:', settings) // Для отладки
    localStorage.setItem('buildingsTableSettings', JSON.stringify(settings))
  }, [sorting, columnVisibility, columnOrder, pagination])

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

  if (isLoading) {
    return (
      <div className="text-center py-8">
        <div className="text-2xl mb-2">⏳</div>
        <p>Загрузка данных...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-600">
        <div className="text-2xl mb-2">❌</div>
        <p>{error}</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Панель управления */}
      <div className="bg-white p-4 rounded-lg shadow-sm">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          {/* Глобальный поиск */}
          <div className="flex items-center gap-2">
            <input
              placeholder="Глобальный поиск..."
              className="px-3 py-2 border border-gray-300 rounded-md"
              onChange={(e) => table.setGlobalFilter(e.target.value)}
            />
          </div>
          
          {/* Статистика */}
          <div className="text-sm text-gray-600">
            Всего записей: {table.getFilteredRowModel().rows.length} из {buildings.length}
          </div>
        </div>
      </div>

      {/* Таблица */}
      <div className="bg-white rounded-lg shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full">
            {/* Заголовок */}
            <thead className="bg-gray-50">
              {table.getHeaderGroups().map(headerGroup => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map(header => (
                    <th
                      key={header.id}
                      className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-b border-r border-gray-100 hover:bg-gray-100 transition-all"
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
                            className="text-gray-500 font-mono text-sm cursor-pointer hover:text-gray-700 flex-shrink-0"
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
            <tbody className="divide-y divide-gray-100">
              {table.getRowModel().rows.map((row, index) => (
                <tr 
                  key={row.id}
                  className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} cursor-pointer transition-colors hover:bg-blue-50 focus-within:bg-blue-50`}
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
                    <td key={cell.id} className="px-4 py-3 text-sm text-gray-900 border-b border-r border-gray-100">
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
      <div className="bg-white p-4 rounded-lg shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              className="px-3 py-1 bg-blue-500 text-white rounded disabled:bg-gray-300"
            >
              {'<<'}
            </button>
            <button
              onClick={table.previousPage}
              disabled={!table.getCanPreviousPage()}
              className="px-3 py-1 bg-blue-500 text-white rounded disabled:bg-gray-300"
            >
              Назад
            </button>
            <span className="text-sm">
              Страница {table.getState().pagination.pageIndex + 1} из {table.getPageCount()}
            </span>
            <button
              onClick={table.nextPage}
              disabled={!table.getCanNextPage()}
              className="px-3 py-1 bg-blue-500 text-white rounded disabled:bg-gray-300"
            >
              Далее
            </button>
            <button
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              className="px-3 py-1 bg-blue-500 text-white rounded disabled:bg-gray-300"
            >
              {'>>'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm">Показать:</span>
            <select
              value={table.getState().pagination.pageSize}
              onChange={(e) => table.setPageSize(Number(e.target.value))}
              className="px-2 py-1 border border-gray-300 rounded text-sm"
            >
              {[10, 20, 30, 40, 50].map(pageSize => (
                <option key={pageSize} value={pageSize}>
                  {pageSize}
                </option>
              ))}
            </select>
            <span className="text-sm">записей</span>
          </div>
        </div>
      </div>

      {/* Контекстное меню выбора колонок */}
      {contextMenu.show && (
        <div
          className="fixed bg-white border border-gray-300 rounded-lg shadow-lg py-2 z-50 min-w-64"
          style={{
            left: contextMenu.x,
            top: contextMenu.y,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-2 text-sm font-semibold text-gray-700 border-b">
            Настройка колонок
          </div>
          
          <div className="border-t max-h-96 overflow-y-auto">
            {columnOrder.map((columnId, index) => {
              const column = table.getAllLeafColumns().find(col => col.id === columnId)
              if (!column) return null
              
              return (
                <div
                  key={columnId}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50"
                >
                  <input
                    type="checkbox"
                    checked={column.getIsVisible()}
                    onChange={() => column.toggleVisibility()}
                    className="rounded text-blue-600"
                  />
                  <span className="text-sm text-gray-700 flex-1">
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
  )
}