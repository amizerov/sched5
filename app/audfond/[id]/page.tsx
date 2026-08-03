import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import AppShell from '@/components/AppShell'
import { getBuildingDetails } from '../actions'
import RoomsTable from './RoomsTable'

const cardClassName = 'rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]'

function parseId(value: string): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : NaN
}

function formatFloorRange(minFloor?: number | null, maxFloor?: number | null): string {
  if (minFloor == null && maxFloor == null) return 'Не указан'
  if (minFloor === maxFloor) return `${minFloor}`
  if (minFloor == null) return `до ${maxFloor}`
  if (maxFloor == null) return `от ${minFloor}`
  return `${minFloor} - ${maxFloor}`
}

async function BuildingDetailsContent({ params }: { params: Promise<{ id: string }> }) {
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
    <AppShell mainClassName="px-4 pb-6 pt-3">
        <section className="mb-2 grid gap-3 lg:grid-cols-[1fr_468px]">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-4 lg:block">
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1.5">
                <h1 className="text-[23px] font-bold leading-7 text-black">{title}</h1>
                {building.name_short && building.name_short !== building.name ? (
                  <span className="text-sm font-medium text-[#64748b]">{building.name_short}</span>
                ) : null}
                <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[#64748b]">
                  Здание #{building.building_id}
                </span>
              </div>
              <Link
                href="/audfond"
                className="inline-flex shrink-0 items-center rounded-md px-0 py-1 text-sm font-medium text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2 lg:hidden"
              >
                ← Назад
              </Link>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-sm text-[#020817]">
              <span className="rounded-md bg-[#f8fafc] px-3 py-1">
                Кампус: <span className="font-semibold">{building.campus_name || 'Не указан'}</span>
              </span>
              <span className="rounded-md bg-[#f8fafc] px-3 py-1">
                Аудиторий: <span className="font-semibold">{building.room_count ?? 0}</span>
              </span>
              <span className="rounded-md bg-[#f8fafc] px-3 py-1">
                Доступных: <span className="font-semibold">{building.accessible_room_count}</span>
              </span>
            </div>

          </div>

          <div className="grid items-start gap-2">
            <div className="hidden justify-end lg:flex">
              <Link
                href="/audfond"
                className="inline-flex items-center rounded-md px-0 py-1 text-sm font-medium text-[#475569] transition-colors hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
              >
                ← Назад
              </Link>
            </div>
            <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[#2f6f9f]">Адрес</span>
                <span className="min-w-0 truncate text-sm font-semibold leading-5 text-[#020817]" title={building.address || 'Не указан'}>
                  {building.address || 'Не указан'}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className={`${cardClassName} overflow-hidden`}>
          {building.rooms.length === 0 ? (
            <>
              <div className="border-b border-[#e2e8f0] px-5 py-3">
                <h2 className="text-lg font-bold leading-6 text-black">Аудитории здания</h2>
              </div>
              <div className="px-5 py-8 text-center text-sm text-[#64748b]">
                Для этого здания аудитории не найдены.
              </div>
            </>
          ) : (
            <RoomsTable rooms={building.rooms} />
          )}
        </section>
    </AppShell>
  )
}

export default function BuildingDetailsPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#64748b]">Загрузка здания...</div>}>
      <BuildingDetailsContent {...props} />
    </Suspense>
  )
}
