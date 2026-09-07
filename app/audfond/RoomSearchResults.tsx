'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import type { RoomSearchResult } from './actions'
import RoomEditorDialog from './RoomEditorDialog'
import type { RoomEditorData } from './roomActions'

type RoomSearchResultsProps = {
  rooms: RoomSearchResult[]
  totalRooms: number
  totalBuildings: number
  pageIndex: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
}

function formatFloor(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) return '-'
  if (minFloor === maxFloor) return `${minFloor}`
  if (minFloor == null) return `${maxFloor}`
  if (maxFloor == null) return `${minFloor}`
  return `${minFloor}-${maxFloor}`
}

function roomLabel(room: RoomSearchResult): string {
  return room.room_number || room.room_name || `#${room.room_id}`
}

function formatCount(value: number, one: string, few: string, many: string): string {
  const mod100 = value % 100
  const mod10 = value % 10
  const word = mod100 >= 11 && mod100 <= 14
    ? many
    : mod10 === 1
      ? one
      : mod10 >= 2 && mod10 <= 4
        ? few
        : many

  return `${value} ${word}`
}

export default function RoomSearchResults({
  rooms,
  totalRooms,
  totalBuildings,
  pageIndex,
  pageSize,
  onPageChange,
  onPageSizeChange
}: RoomSearchResultsProps) {
  const router = useRouter()
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null)
  const [savedRooms, setSavedRooms] = useState<Record<number, RoomEditorData>>({})
  const pageCount = Math.max(1, Math.ceil(totalRooms / pageSize))
  const displayedRooms = useMemo(
    () => rooms.map((room) => savedRooms[room.room_id] ? { ...room, ...savedRooms[room.room_id] } : room),
    [rooms, savedRooms]
  )
  const groups = useMemo(() => {
    const grouped = new Map<number, { building: RoomSearchResult; rooms: RoomSearchResult[] }>()

    displayedRooms.forEach((room) => {
      const current = grouped.get(room.building_id)
      if (current) {
        current.rooms.push(room)
      } else {
        grouped.set(room.building_id, { building: room, rooms: [room] })
      }
    })

    return Array.from(grouped.values())
  }, [displayedRooms])

  if (totalRooms === 0) {
    return (
      <div className="rounded-lg border border-[#e2e8f0] bg-white px-5 py-10 text-center text-sm text-[#64748b] shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        По вашему запросу аудитории и здания не найдены.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="text-sm font-medium text-[#475569]">
        Найдено {formatCount(totalRooms, 'аудитория', 'аудитории', 'аудиторий')} в {formatCount(totalBuildings, 'здании', 'зданиях', 'зданиях')}
      </div>

      {groups.map(({ building, rooms: buildingRooms }) => {
        const buildingTitle = building.building_name || building.building_name_short || `Здание ${building.building_id}`
        const shortName = building.building_name_short && building.building_name_short !== buildingTitle
          ? ` · ${building.building_name_short}`
          : ''

        return (
          <section
            key={building.building_id}
            className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]"
          >
            <button
              type="button"
              onClick={() => router.push(`/audfond/${building.building_id}`)}
              className="app-focus-ring flex w-full items-start justify-between gap-4 border-b border-[#e2e8f0] px-4 py-3 text-left transition-colors hover:bg-[#f8fafc]"
            >
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[#020817]">{buildingTitle}{shortName}</span>
                <span className="mt-0.5 block truncate text-xs text-[#64748b]">
                  {[building.campus_name, building.building_address].filter(Boolean).join(' · ') || 'Адрес не указан'}
                </span>
              </span>
              <span className="shrink-0 text-sm font-semibold text-[#475569]">
                {formatCount(buildingRooms.length, 'аудитория', 'аудитории', 'аудиторий')}
              </span>
            </button>

            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-[#f8fafc]">
                  <tr>
                    {['Аудитория', 'Этаж', 'Мест', 'Факультет', 'Доступность'].map((header) => (
                      <th key={header} className="border-b border-[#e2e8f0] px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-[#475569]">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]">
                  {buildingRooms.map((room, index) => (
                    <tr
                      key={room.room_id}
                      tabIndex={0}
                      role="link"
                      onClick={() => setSelectedRoomId(room.room_id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setSelectedRoomId(room.room_id)
                        }
                      }}
                      className={`${index % 2 === 0 ? 'bg-white' : 'bg-[#fbfdff]'} cursor-pointer transition-colors hover:bg-[#eaf3fb] focus:bg-[#eaf3fb] focus:outline-none`}
                    >
                      <td className="px-4 py-2.5 text-sm">
                        <div className="font-semibold text-[#2563eb]">{roomLabel(room)}</div>
                        {room.room_name && room.room_name !== room.room_number ? (
                          <div className="text-xs text-[#64748b]">{room.room_name}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-2.5 text-sm text-[#475569]">{formatFloor(room.floor_min, room.floor_max)}</td>
                      <td className="px-4 py-2.5 text-sm text-[#475569]">{room.capacity ?? '-'}</td>
                      <td className="px-4 py-2.5 text-sm text-[#475569]">{room.faculty_name || '-'}</td>
                      <td className="px-4 py-2.5 text-sm">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${room.is_fit_for_disabled ? 'bg-emerald-100 text-emerald-700' : 'bg-[#f1f5f9] text-[#475569]'}`}>
                          {room.is_fit_for_disabled ? 'Доступная' : 'Обычная'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      })}

      <div className="rounded-lg border border-[#e2e8f0] bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => onPageChange(0)} disabled={pageIndex === 0} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">{'<<'}</button>
            <button type="button" onClick={() => onPageChange(pageIndex - 1)} disabled={pageIndex === 0} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">Назад</button>
            <span className="text-sm text-[#020817]">Страница {pageIndex + 1} из {pageCount}</span>
            <button type="button" onClick={() => onPageChange(pageIndex + 1)} disabled={pageIndex >= pageCount - 1} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">Далее</button>
            <button type="button" onClick={() => onPageChange(pageCount - 1)} disabled={pageIndex >= pageCount - 1} className="cursor-pointer rounded-md bg-[#3b7fb3] px-3 py-1.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-[#cbd5e1]">{'>>'}</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#020817]">
            Показать:
            <select value={pageSize} onChange={(event) => onPageSizeChange(Number(event.target.value))} className="h-9 rounded-md border border-[#cbd5e1] bg-white px-2 shadow-sm focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25">
              {[5, 6, 7, 8, 9, 10, 20, 30, 40, 50].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            записей
          </label>
        </div>
      </div>
      <RoomEditorDialog
        roomId={selectedRoomId}
        onClose={() => setSelectedRoomId(null)}
        onSaved={(room) => setSavedRooms((current) => ({ ...current, [room.room_id]: room }))}
      />
    </div>
  )
}
