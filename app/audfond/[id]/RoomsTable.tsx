'use client'

import { useMemo, useState } from 'react'
import type { BuildingRoom } from '../actions'

function formatRoomFloor(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) return '-'
  if (minFloor === maxFloor) return `${minFloor}`
  if (minFloor == null) return `${maxFloor}`
  if (maxFloor == null) return `${minFloor}`
  return `${minFloor}-${maxFloor}`
}

export default function RoomsTable({ rooms }: { rooms: BuildingRoom[] }) {
  const [pageIndex, setPageIndex] = useState(0)
  const [pageSize, setPageSize] = useState(10)

  const pageCount = Math.max(1, Math.ceil(rooms.length / pageSize))
  const normalizedPageIndex = Math.min(pageIndex, pageCount - 1)
  const currentRows = useMemo(() => {
    const start = normalizedPageIndex * pageSize
    return rooms.slice(start, start + pageSize)
  }, [normalizedPageIndex, pageSize, rooms])

  const canPreviousPage = normalizedPageIndex > 0
  const canNextPage = normalizedPageIndex < pageCount - 1

  const changePageSize = (value: number) => {
    setPageSize(value)
    setPageIndex(0)
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-[#f8fafc]">
            <tr>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Аудитория</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Этаж</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Вместимость</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Тип мест</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Площадь</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Факультет</th>
              <th className="border-b border-[#e2e8f0] px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">Доступность</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e8f0]">
            {currentRows.map((room, index) => {
              const roomLabel = room.room_number || room.room_name || `#${room.room_id}`

              return (
                <tr key={room.room_id} className={index % 2 === 0 ? 'bg-white' : 'bg-[#fbfdff]'}>
                  <td className="px-4 py-3 text-sm text-[#020817]">
                    <div className="font-semibold">{roomLabel}</div>
                    {room.room_name && room.room_name !== room.room_number ? (
                      <div className="text-xs text-[#64748b]">{room.room_name}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-sm text-[#475569]">{formatRoomFloor(room.floor_min, room.floor_max)}</td>
                  <td className="px-4 py-3 text-sm text-[#475569]">{room.capacity ?? '-'}</td>
                  <td className="px-4 py-3 text-sm text-[#475569]">{room.capacity_types || '-'}</td>
                  <td className="px-4 py-3 text-sm text-[#475569]">{room.area != null ? `${room.area.toFixed(2)} м²` : '-'}</td>
                  <td className="px-4 py-3 text-sm text-[#475569]">{room.faculty_name || '-'}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${room.is_fit_for_disabled ? 'bg-emerald-100 text-emerald-700' : 'bg-[#f1f5f9] text-[#475569]'}`}>
                      {room.is_fit_for_disabled ? 'Доступна' : 'Обычная'}
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between border-t border-[#e2e8f0] bg-white px-4 py-4">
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
            {[10, 20, 30, 40, 50].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <span className="text-sm text-[#020817]">записей</span>
        </div>
      </div>
    </>
  )
}
