import Link from 'next/link';
import { Suspense } from 'react';

// Компонент для демонстрации возможностей Next.js 16
function SystemStats() {
  return (
    <div className="mt-8 p-4 bg-white rounded-lg shadow-md">
      <h3 className="text-lg font-semibold text-gray-800 mb-2">
        Статистика системы
      </h3>
      <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
        <div>
          <span className="font-medium">Next.js:</span> 16.x
        </div>
        <div>
          <span className="font-medium">React:</span> 19.1.0
        </div>
        <div>
          <span className="font-medium">TypeScript:</span> 5+
        </div>
        <div>
          <span className="font-medium">TailwindCSS:</span> 4
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-800 mb-8">Система управления расписанием</h1>
        
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <Link href="/groups">
            <div className="w-48 h-48 bg-gradient-to-br from-green-400 to-green-600 hover:from-green-500 hover:to-green-700 rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-white group">
              <div className="text-6xl mb-4 group-hover:scale-110 transition-transform duration-200">
                👥
              </div>
              <h2 className="text-2xl font-bold group-hover:scale-105 transition-transform duration-200">
                Группы
              </h2>
              <p className="text-sm opacity-90 mt-2">
                Управление группами студентов
              </p>
            </div>
          </Link>

          <Link href="/schedule/">
            <div className="w-48 h-48 bg-gradient-to-br from-blue-400 to-blue-600 hover:from-blue-500 hover:to-blue-700 rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-white group">
              <div className="text-6xl mb-4 group-hover:scale-110 transition-transform duration-200">
                📅
              </div>
              <h2 className="text-2xl font-bold group-hover:scale-105 transition-transform duration-200">
                Расписание
              </h2>
              <p className="text-sm opacity-90 mt-2">
                Формирование расписания
              </p>
            </div>
          </Link>

          <Link href="/audfond/">
            <div className="w-48 h-48 bg-gradient-to-br from-purple-400 to-purple-600 hover:from-purple-500 hover:to-purple-700 rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-white group">
              <div className="text-6xl mb-4 group-hover:scale-110 transition-transform duration-200">
                🏢
              </div>
              <h2 className="text-2xl font-bold group-hover:scale-105 transition-transform duration-200">
                Аудиторный фонд
              </h2>
              <p className="text-sm opacity-90 mt-2">
                Управление аудиториями
              </p>
            </div>
          </Link>

          <Link href="/educplans">
            <div className="w-48 h-48 bg-gradient-to-br from-yellow-400 to-orange-500 hover:from-yellow-500 hover:to-orange-600 rounded-lg shadow-lg hover:shadow-xl transition-all duration-200 cursor-pointer flex flex-col items-center justify-center text-white group">
              <div className="text-6xl mb-4 group-hover:scale-110 transition-transform duration-200">
                📚
              </div>
              <h2 className="text-2xl font-bold group-hover:scale-105 transition-transform duration-200">
                Учебные планы
              </h2>
              <p className="text-sm opacity-90 mt-2">
                Просмотр и анализ планов
              </p>
            </div>
          </Link>
        </div>
        
        <Suspense fallback={<div className="animate-pulse bg-gray-200 rounded-lg h-32"></div>}>
          <SystemStats />
        </Suspense>
      </div>
    </div>
  );
}
