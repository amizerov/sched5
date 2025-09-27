'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'

interface SeriesSummary {
  id: string
  subject: string
  course: string
  year: string
  semester: string
  lessonType: string
  typeBusiness: string
  createdAt: string
  lessonsCount: number
}

export default function SeriesListPage() {
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Временные тестовые данные
  const [series] = useState<SeriesSummary[]>([
    {
      id: '1',
      subject: 'Математический анализ',
      course: '1-ый',
      year: '2025-2026',
      semester: 'Осенний',
      lessonType: 'Лекция',
      typeBusiness: 'Бакалавр',
      createdAt: '2025-09-27',
      lessonsCount: 36
    },
    {
      id: '2', 
      subject: 'Органическая химия',
      course: '2-ой',
      year: '2025-2026',
      semester: 'Осенний',
      lessonType: 'Лабораторная работа',
      typeBusiness: 'Магистр',
      createdAt: '2025-09-26',
      lessonsCount: 18
    }
  ])

  // Загружаем данные о факультете из сессии при инициализации
  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoading(false)
  }, [])

  const handleDeleteSeries = (id: string) => {
    if (window.confirm('Удалить серию занятий? Это действие нельзя отменить.')) {
      // TODO: Реализовать удаление серии
      console.log('Удаление серии:', id)
    }
  }

  // Показываем загрузку пока проверяем сессию
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка...</p>
        </div>
      </div>
    )
  }

  // Если факультет не выбран, показываем сообщение
  if (!selectedFaculty) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center py-12">
            <div className="text-6xl mb-4">🏛️</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Факультет не выбран</h2>
            <p className="text-gray-600 mb-6">
              Для работы с сериями занятий необходимо сначала выбрать факультет
            </p>
            <Link
              href="/schedule"
              className="inline-block px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
            >
              Выбрать факультет
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Навигация */}
        <div className="mb-4">
          <Link
            href="/schedule"
            className="text-gray-600 hover:text-gray-900 flex items-center mb-2"
          >
            ← Вернуться к главной
          </Link>
        </div>

        {/* Заголовок и информация о факультете */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Серии занятий</h1>
            <div className="mt-2 text-sm text-gray-600">
              <span className="font-medium">{selectedFaculty.name}</span>
              <span className="ml-2">(ID: {selectedFaculty.id})</span>
            </div>
          </div>
          <Link
            href="/schedule/series/new"
            className="px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
          >
            Создать серию
          </Link>
        </div>

        {/* Список серий */}
        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          {series.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">📋</div>
              <h3 className="text-xl font-medium text-gray-900 mb-2">Нет созданных серий</h3>
              <p className="text-gray-500 mb-6">
                Создайте первую серию занятий для факультета "{selectedFaculty.name}"
              </p>
              <Link
                href="/schedule/series/new"
                className="inline-block px-6 py-3 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors"
              >
                Создать серию
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Предмет
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Курс и год
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Тип
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Занятий
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Создано
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Действия
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {series.map((item) => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">{item.subject}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{item.course} курс • {item.typeBusiness}</div>
                        <div className="text-sm text-gray-500">{item.year} • {item.semester}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                          {item.lessonType}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {item.lessonsCount}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {new Date(item.createdAt).toLocaleDateString('ru-RU')}
                      </td>
                      <td className="px-6 py-4 text-sm font-medium space-x-2">
                        <Link
                          href={`/schedule/series/${item.id}`}
                          className="text-blue-600 hover:text-blue-900"
                        >
                          Редактировать
                        </Link>
                        <button 
                          onClick={() => handleDeleteSeries(item.id)}
                          className="text-red-600 hover:text-red-900"
                        >
                          Удалить
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
