import Link from 'next/link'
import { notFound } from 'next/navigation'

import { logoutAction } from '@/lib/auth/actions'
import { getBuildingDetails } from '../actions'
import RoomsTable from './RoomsTable'

const navLinkClassName = 'rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const activeNavLinkClassName = 'rounded-md bg-[#eaf3fb] px-3 py-2 text-[#2f6f9f] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const cardClassName = 'rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]'

function AppHeader() {
  return (
    <header className="border-b border-[#e2e8f0] bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-4">
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
            <img src="/images/logo/znak-NIVC-110x100.jpg" alt="Логотип НИВЦ МГУ" className="h-10 w-11 object-contain" />
            <span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
              АИС &quot;Расписание&quot;
            </span>
          </Link>

          <nav className="flex items-center gap-1 text-sm font-medium">
            <Link href="/schedule/timetable" className={navLinkClassName}>Главная</Link>
            <Link href="/schedule/audiences" className={navLinkClassName}>Группы</Link>
            <Link href="/audfond" className={activeNavLinkClassName} aria-current="page">Аудитории</Link>
            <Link href="/educplans" className={navLinkClassName}>Учебные планы</Link>
          </nav>
        </div>

        <form action={logoutAction}>
          <button
            type="submit"
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md border border-[#cbd5e1] bg-white px-4 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
          >
            Выход
          </button>
        </form>
      </div>
    </header>
  )
}

function AppFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs leading-5 text-[#64748b]">
      © 2025 НИВЦ МГУ имени М.В.Ломоносова
    </footer>
  )
}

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
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-8 pt-4">
        <section className="mb-3 grid gap-4 lg:grid-cols-[1fr_468px]">
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-4 lg:block">
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <h1 className="text-2xl font-bold leading-8 text-black">{title}</h1>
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

            <div className="mt-4 flex flex-wrap gap-2 text-sm text-[#020817]">
              <span className="rounded-md bg-[#f8fafc] px-3 py-1.5">
                Кампус: <span className="font-semibold">{building.campus_name || 'Не указан'}</span>
              </span>
              <span className="rounded-md bg-[#f8fafc] px-3 py-1.5">
                Аудиторий: <span className="font-semibold">{building.room_count ?? 0}</span>
              </span>
              <span className="rounded-md bg-[#f8fafc] px-3 py-1.5">
                Доступных: <span className="font-semibold">{building.accessible_room_count}</span>
              </span>
            </div>

            <div className="mt-4 flex gap-5 text-sm leading-6">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748b]">Факультеты</span>
              <span className="text-[#020817]">{building.faculties || 'Нет привязанных факультетов'}</span>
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
            <div className="rounded-lg border border-[#bfdbfe] bg-[#eff6ff] px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-[#2f6f9f]">Адрес</span>
                <span className="min-w-0 truncate text-sm font-semibold leading-6 text-[#020817]" title={building.address || 'Не указан'}>
                  {building.address || 'Не указан'}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className={`${cardClassName} overflow-hidden`}>
          <div className="border-b border-[#e2e8f0] px-5 py-4">
            <h2 className="text-lg font-bold leading-7 text-black">Аудитории здания</h2>
          </div>

          {building.rooms.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#64748b]">
              Для этого здания аудитории не найдены.
            </div>
          ) : (
            <RoomsTable rooms={building.rooms} />
          )}
        </section>
      </main>
      <AppFooter />
    </div>
  )
}
