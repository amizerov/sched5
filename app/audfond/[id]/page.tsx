import Link from 'next/link'
import { notFound } from 'next/navigation'

import { getBuildingDetails } from '../actions'

function parseId(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : NaN
}

function formatFloorRange(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) {
    return 'Не указан'
  }

  if (minFloor === maxFloor) {
    return `${minFloor}`
  }

  if (minFloor == null) {
    return `до ${maxFloor}`
  }

  if (maxFloor == null) {
    return `от ${minFloor}`
  }

  return `${minFloor} - ${maxFloor}`
}

function formatRoomFloor(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) {
    return '-'
  }

  if (minFloor === maxFloor) {
    return `${minFloor}`
  }

  if (minFloor == null) {
    return `${maxFloor}`
  }

  if (maxFloor == null) {
    return `${minFloor}`
  }

  return `${minFloor}-${maxFloor}`
}

export default async function BuildingDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const buildingId = parseId(id)

  if (!Number.isFinite(buildingId) || buildingId <= 0) {
    notFound()
  }

  const building = await getBuildingDetails(buildingId)
  if (!building) {
    notFound()
  }

  const title = building.name || building.name_short || `Здание ${building.building_id}`

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="space-y-3">
          <Link href="/audfond" className="inline-flex items-center text-sm text-gray-600 transition-colors hover:text-gray-900">
            ← К списку зданий
          </Link>

          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="space-y-2">
                <div className="text-sm font-medium uppercase tracking-[0.2em] text-gray-500">
                  Здание #{building.building_id}
                </div>
                <h1 className="text-3xl font-semibold text-gray-900">{title}</h1>
                {building.name_short && building.name_short !== building.name && (
                  <p className="text-lg text-gray-600">{building.name_short}</p>
                )}
                <div className="flex flex-wrap gap-2 text-sm text-gray-600">
                  <span className="rounded-full bg-gray-100 px-3 py-1">Кампус: {building.campus_name || 'Не указан'}</span>
                  <span className="rounded-full bg-gray-100 px-3 py-1">Аудиторий: {building.room_count ?? 0}</span>
                  <span className="rounded-full bg-gray-100 px-3 py-1">Доступных: {building.accessible_room_count}</span>
                </div>
              </div>

              <div className="grid min-w-full gap-3 sm:grid-cols-2 md:min-w-[320px]">
                <div className="rounded-xl bg-blue-50 p-4">
                  <div className="text-sm text-blue-700">Адрес</div>
                  <div className="mt-1 font-medium text-blue-950">{building.address || 'Не указан'}</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-4">
                  <div className="text-sm text-emerald-700">Этажи</div>
                  <div className="mt-1 font-medium text-emerald-950">
                    {formatFloorRange(building.min_floor, building.max_floor)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-100 md:col-span-2">
            <div className="text-sm font-medium text-gray-500">Факультеты</div>
            <div className="mt-2 text-base text-gray-900">{building.faculties || 'Нет привязанных факультетов'}</div>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-gray-100">
            <div className="text-sm font-medium text-gray-500">Короткое название</div>
            <div className="mt-2 text-base text-gray-900">{building.name_short || 'Не указано'}</div>
          </div>
        </div>

        <div className="rounded-2xl bg-white shadow-sm ring-1 ring-gray-100">
          <div className="border-b border-gray-100 px-6 py-4">
            <h2 className="text-xl font-semibold text-gray-900">Аудитории здания</h2>
            <p className="mt-1 text-sm text-gray-600">Список помещений с этажами, вместимостью и привязкой к факультету.</p>
          </div>

          {building.rooms.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-gray-500">Для этого здания аудитории не найдены.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Аудитория</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Этаж</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Вместимость</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Тип мест</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Площадь</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Факультет</th>
                    <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">Доступность</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {building.rooms.map((room, index) => {
                    const roomLabel = room.room_number || room.room_name || `#${room.room_id}`

                    return (
                      <tr key={room.room_id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                        <td className="px-4 py-3 text-sm text-gray-900">
                          <div className="font-medium">{roomLabel}</div>
                          {room.room_name && room.room_name !== room.room_number && (
                            <div className="text-xs text-gray-500">{room.room_name}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-700">{formatRoomFloor(room.floor_min, room.floor_max)}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{room.capacity ?? '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{room.capacity_types || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{room.area != null ? `${room.area.toFixed(2)} м²` : '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{room.faculty_name || '-'}</td>
                        <td className="px-4 py-3 text-sm">
                          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${room.is_fit_for_disabled ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                            {room.is_fit_for_disabled ? 'Доступна' : 'Обычная'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}