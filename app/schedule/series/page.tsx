import { Suspense } from 'react'
import SeriesListClient from './series-list-client'

function SeriesListFallback() {
  return (
    <div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Загрузка…</p>
      </div>
    </div>
  )
}

export default function SeriesListPage() {
  return (
    <Suspense fallback={<SeriesListFallback />}>
      <SeriesListClient />
    </Suspense>
  )
}
