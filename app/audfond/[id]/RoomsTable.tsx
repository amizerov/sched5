'use client'

import { ReactNode, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { BuildingRoom } from '../actions'
import RoomEditorDialog from '../RoomEditorDialog'
import type { RoomEditorData } from '../roomActions'

type SortKey = 'room' | 'floor' | 'capacity' | 'type' | 'area' | 'faculty'
type SortDirection = 'asc' | 'desc'

function formatRoomFloor(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) return '-'
  if (minFloor === maxFloor) return `${minFloor}`
  if (minFloor == null) return `${maxFloor}`
  if (maxFloor == null) return `${minFloor}`
  return `${minFloor}-${maxFloor}`
}

function getRoomLabel(room: BuildingRoom): string {
  return room.room_number || room.room_name || `#${room.room_id}`
}

function normalizeSearch(value: unknown): string {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function compareValues(a: string | number, b: string | number, direction: SortDirection): number {
  const result = typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'ru', { numeric: true, sensitivity: 'base' })

  return direction === 'asc' ? result : -result
}

export default function RoomsTable({ rooms, buildingId, buildingName }: { rooms: BuildingRoom[]; buildingId: number; buildingName: string }) {
  const router = useRouter()
  const [roomRows, setRoomRows] = useState(rooms)
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('room')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null)
  const [isAddingRoom, setIsAddingRoom] = useState(false)

  useEffect(() => setRoomRows(rooms), [rooms])

  const filteredRows = useMemo(() => {
    const query = normalizeSearch(searchQuery)
    if (!query) return roomRows

    return roomRows.filter((room) => {
      const values = [
        getRoomLabel(room),
        room.room_name,
        formatRoomFloor(room.floor_min, room.floor_max),
        room.capacity,
        room.capacity_types,
        room.area,
        room.faculty_name
      ]

      return normalizeSearch(values.join(' ')).includes(query)
    })
  }, [roomRows, searchQuery])

  const handleRoomSaved = (savedRoom: RoomEditorData) => {
    setRoomRows((current) => savedRoom.building_id === buildingId
      ? current.map((room) => room.room_id === savedRoom.room_id ? savedRoom : room)
      : current.filter((room) => room.room_id !== savedRoom.room_id))
    router.refresh()
  }

  const sortedRows = useMemo(() => {
    const rows = [...filteredRows]

    rows.sort((a, b) => {
      switch (sortKey) {
        case 'room':
          return compareValues(getRoomLabel(a), getRoomLabel(b), sortDirection)
        case 'floor':
          return compareValues(a.floor_min ?? -1, b.floor_min ?? -1, sortDirection)
        case 'capacity':
          return compareValues(a.capacity ?? -1, b.capacity ?? -1, sortDirection)
        case 'type':
          return compareValues(a.capacity_types || '', b.capacity_types || '', sortDirection)
        case 'area':
          return compareValues(a.area ?? -1, b.area ?? -1, sortDirection)
        case 'faculty':
          return compareValues(a.faculty_name || '', b.faculty_name || '', sortDirection)
        default:
          return 0
      }
    })

    return rows
  }, [filteredRows, sortDirection, sortKey])

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize))
  const normalizedPageIndex = Math.min(pageIndex, pageCount - 1)
  const currentRows = useMemo(() => {
    const start = normalizedPageIndex * pageSize
    return sortedRows.slice(start, start + pageSize)
  }, [normalizedPageIndex, pageSize, sortedRows])

  const canPreviousPage = normalizedPageIndex > 0
  const canNextPage = normalizedPageIndex < pageCount - 1

  const changePageSize = (value: number) => {
    setPageSize(value)
    setPageIndex(0)
  }

  const changeSearchQuery = (value: string) => {
    setSearchQuery(value)
    setPageIndex(0)
  }

  const changeSort = (key: SortKey) => {
    const nextDirection = sortKey === key && sortDirection === 'asc' ? 'desc' : 'asc'
    setSortKey(key)
    setSortDirection(nextDirection)
    setPageIndex(0)
  }

  const sortMark = (key: SortKey) => {
    if (sortKey !== key) return '↕'
    return sortDirection === 'asc' ? '↑' : '↓'
  }

  const SortHeader = ({ sort, children }: { sort: SortKey; children: ReactNode }) => (
    <th
      aria-sort={sortKey === sort ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'}
      className="border-b border-[#e2e8f0] px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]"
    >
      <button
        type="button"
        onClick={() => changeSort(sort)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 text-left uppercase tracking-wider transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
      >
        <span>{children}</span>
        <span className="text-[#64748b]">{sortMark(sort)}</span>
      </button>
    </th>
  )

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-[#e2e8f0] bg-white px-5 py-3 sm:flex-nowrap">
        <h2 className="shrink-0 text-lg font-bold leading-6 text-black">Аудитории здания</h2>
        <div className="ml-auto flex min-w-0 items-center justify-end gap-2">
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => changeSearchQuery(event.target.value)}
            placeholder="Поиск по аудиториям..."
            className="h-9 min-w-0 w-[320px] max-w-full rounded-md border border-[#cbd5e1] bg-white px-3 text-sm text-[#020817] shadow-sm placeholder:text-[#94a3b8] focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
          />
          <button
            type="button"
            onClick={() => setIsAddingRoom(true)}
            className="app-focus-ring inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-[#b58a00] bg-[#f0c419] px-4 text-sm font-semibold text-[#2b2410] shadow-sm transition-colors hover:bg-[#e5b914]"
          >
            Добавить аудиторию
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-[#f8fafc]">
            <tr>
              <SortHeader sort="room">Аудитория</SortHeader>
              <SortHeader sort="floor">Этаж</SortHeader>
              <SortHeader sort="capacity">Мест</SortHeader>
              <SortHeader sort="type">Тип мест</SortHeader>
              <SortHeader sort="area">Площадь</SortHeader>
              <SortHeader sort="faculty">Факультет</SortHeader>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {currentRows.map((room, index) => {
              const roomLabel = getRoomLabel(room)

              return (
                <tr
                  key={room.room_id}
                  role="button"
                  tabIndex={0}
                  aria-label={`Редактировать аудиторию ${roomLabel}`}
                  onClick={() => setSelectedRoomId(room.room_id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedRoomId(room.room_id)
                    }
                  }}
                  className={`${index % 2 === 0 ? 'bg-white' : 'bg-[#fbfdff]'} cursor-pointer transition-colors hover:bg-[#eaf3fb] focus:bg-[#eaf3fb] focus:outline-none`}
                >
                  <td className="px-4 py-2.5 text-sm text-[#020817]">
                    <div className="font-semibold">{roomLabel}</div>
                    {room.room_name && room.room_name !== room.room_number ? (
                      <div className="text-xs text-[#64748b]">{room.room_name}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-2.5 text-sm text-[#475569]">{formatRoomFloor(room.floor_min, room.floor_max)}</td>
                  <td className="px-4 py-2.5 text-sm text-[#475569]">{room.capacity ?? '-'}</td>
                  <td className="px-4 py-2.5 text-sm text-[#475569]">{room.capacity_types || '-'}</td>
                  <td className="px-4 py-2.5 text-sm text-[#475569]">{room.area != null ? `${room.area.toFixed(2)} м²` : '-'}</td>
                  <td className="px-4 py-2.5 text-sm text-[#475569]">{room.faculty_name || '-'}</td>
                </tr>
              )
            })}
            {currentRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#64748b]">
                  По вашему запросу аудитории не найдены.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-[#e2e8f0] bg-white px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPageIndex(0)}
            disabled={!canPreviousPage}
            className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
          >
            {'<<'}
          </button>
          <button
            type="button"
            onClick={() => setPageIndex((page) => Math.max(0, page - 1))}
            disabled={!canPreviousPage}
            className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
          >
            Назад
          </button>
          <span className="text-sm text-[#020817]">
            Страница {normalizedPageIndex + 1} из {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPageIndex((page) => Math.min(pageCount - 1, page + 1))}
            disabled={!canNextPage}
            className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
          >
            Далее
          </button>
          <button
            type="button"
            onClick={() => setPageIndex(pageCount - 1)}
            disabled={!canNextPage}
            className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] disabled:cursor-not-allowed disabled:bg-[#cbd5e1]"
          >
            {'>>'}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-[#020817]">Показать:</span>
          <select
            value={pageSize}
            onChange={(event) => changePageSize(Number(event.target.value))}
            className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 text-sm text-[#020817] shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25"
          >
            {[5, 6, 7, 8, 9, 10, 20, 30, 40, 50].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <span className="text-sm text-[#020817]">записей</span>
        </div>
      </div>
      <RoomEditorDialog
        roomId={selectedRoomId}
        onClose={() => setSelectedRoomId(null)}
        onSaved={handleRoomSaved}
      />
      <RoomEditorDialog
        roomId={null}
        newBuilding={isAddingRoom ? { id: buildingId, name: buildingName } : null}
        onClose={() => setIsAddingRoom(false)}
        onSaved={(room) => {
          setRoomRows((current) => [...current, room])
          setIsAddingRoom(false)
          router.refresh()
        }}
      />
    </>
  )
}
