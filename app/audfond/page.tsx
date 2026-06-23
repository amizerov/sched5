'use client'

import Link from 'next/link'
import BuildingsTable from './BuildingsTable'
import { logoutAction } from '@/lib/auth/actions'

const navLinkClassName = 'rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'
const activeNavLinkClassName = 'rounded-md bg-[#eaf3fb] px-3 py-2 text-[#2f6f9f] shadow-sm focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2'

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

export default function AudfondPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 pb-8 pt-6">
        <BuildingsTable />
      </main>
      <AppFooter />
    </div>
  )
}
