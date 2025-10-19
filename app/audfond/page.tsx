'use client'

import BuildingsTable from './BuildingsTable'

export default function AudfondPage() {
  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Заголовок с кнопкой Назад */}
        <div className="flex items-center justify-between mb-8">
          <div className="text-center flex-1">
            <h1 className="text-4xl font-bold text-gray-900">Аудиторный фонд</h1>
          </div>
          <div>
            <a
              href="/"
              className="inline-flex items-center px-4 py-2 bg-gray-600 text-white font-medium rounded-md hover:bg-gray-700 transition-colors"
            >
              ← Назад
            </a>
          </div>
        </div>

        {/* Продвинутая таблица */}
        <BuildingsTable />
      </div>
    </div>
  )
}
