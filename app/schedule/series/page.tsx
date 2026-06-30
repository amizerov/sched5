import { Suspense } from 'react'
import SeriesList from './components/SeriesList'
import AppShell from '@/components/AppShell'

function SeriesListFallback() {
  return (
    <AppShell mainClassName="flex items-center justify-center px-4 py-12">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
          <p className="text-sm text-[#64748b]">Загрузка…</p>
        </div>
    </AppShell>
  )
}

export default function SeriesListPage() {
  return (
    <Suspense fallback={<SeriesListFallback />}>
      <SeriesList />
    </Suspense>
  )
}
