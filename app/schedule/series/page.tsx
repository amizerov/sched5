import { Suspense } from 'react'
import Link from 'next/link'
import SeriesList from './components/SeriesList'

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
        </div>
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

function SeriesListFallback() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
          <p className="text-sm text-[#64748b]">Загрузка…</p>
        </div>
      </main>
      <AppFooter />
    </div>
  )
}

export default function SeriesListPage() {
  return (
    <Suspense fallback={<SeriesListFallback />}>
      <SeriesList />
    </Suspense>
  )
}
