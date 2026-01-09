'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { loadFacultyFromSession, SelectedFaculty } from '@/lib/facultySession'
import { getSeriesList, getTimetablesByFaculty, type TimetableListItem } from './actions'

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

function classTypeLabel(classTypeId: number | null): string {
  switch (classTypeId) {
    case 1:
      return 'Лекция'
    case 2:
      return 'Семинар'
    case 3:
      return 'Лабораторная работа'
    case 4:
      return 'Практикум'
    case 5:
      return 'Зачет'
    case 6:
      return 'Экзамен'
    default:
      return '—'
  }
}

export default function SeriesListPage() {
  const searchParams = useSearchParams()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [series, setSeries] = useState<SeriesSummary[]>([])
  const [isSeriesLoading, setIsSeriesLoading] = useState(false)
  const [timetables, setTimetables] = useState<TimetableListItem[]>([])
  const [selectedTimetableId, setSelectedTimetableId] = useState<number | null>(null)
  const [isTimetablesLoading, setIsTimetablesLoading] = useState(false)

  const preferredTimetableId = (() => {
    const raw = searchParams?.get('timetableId')
    if (!raw) return null
    const n = Number.parseInt(raw, 10)
    return Number.isFinite(n) && n > 0 ? n : null
  })()

  // Загружаем данные о факультете из сессии при инициализации
  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoading(false)
  }, [])

  useEffect(() => {
    if (!selectedFaculty) return
    setIsTimetablesLoading(true)
    getTimetablesByFaculty(selectedFaculty.id)
      .then((items) => {
        const list = items || []
        setTimetables(list)
        if (preferredTimetableId && list.some((t) => t.id === preferredTimetableId)) {
          setSelectedTimetableId(preferredTimetableId)
        } else {
          setSelectedTimetableId(list.length ? list[0].id : null)
        }
      })
      .catch((e) => {
        console.error('Failed to load timetables', e)
        setTimetables([])
        setSelectedTimetableId(null)
      })
      .finally(() => setIsTimetablesLoading(false))
  }, [selectedFaculty, preferredTimetableId])

  useEffect(() => {
    if (!selectedFaculty) return
    if (!selectedTimetableId) {
      setSeries([])
      return
    }

    setIsSeriesLoading(true)
    getSeriesList({ timetableId: selectedTimetableId })
      .then((items) => {
        setSeries(
          (items || []).map((s) => ({
            id: s.id,
            subject: s.name,
            course: '—',
            year: s.academicYear || '—',
            semester: s.periodName || '—',
            lessonType: classTypeLabel(s.classTypeId),
            typeBusiness: '—',
            createdAt: s.createdAt || '',
            lessonsCount: s.lessonsCount || 0
          }))
        )
      })
      .catch((e) => {
        console.error('Failed to load series list', e)
        setSeries([])
      })
      .finally(() => setIsSeriesLoading(false))
  }, [selectedFaculty, selectedTimetableId])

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

  const activeTimetable = selectedTimetableId
    ? timetables.find((item) => item.id === selectedTimetableId) ?? null
    : null

  const timetableTitle = isTimetablesLoading
    ? 'Загрузка расписания...'
    : activeTimetable?.name || 'Расписание не найдено'

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-7xl mx-auto">
        {/* Заголовок и информация о факультете */}
        <div className="flex justify-between items-start mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Серии занятий</h1>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-gray-600">
              {activeTimetable ? (
                <Link
                  href={`/schedule/timetable/${activeTimetable.id}`}
                  className="rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm text-blue-700 hover:text-blue-900"
                >
                  <span className="text-sm font-medium">{timetableTitle}</span>
                </Link>
              ) : (
                <div className="rounded-lg border border-gray-200 bg-white px-4 py-2 shadow-sm">
                  <span className="text-sm font-medium text-gray-900">{timetableTitle}</span>
                </div>
              )}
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
          {isTimetablesLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Загрузка расписаний...</p>
            </div>
          ) : !selectedTimetableId ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🗓️</div>
              <h3 className="text-xl font-medium text-gray-900 mb-2">Нет доступных расписаний</h3>
              <p className="text-gray-500">
                Для факультета "{selectedFaculty.name}" не найдено расписаний. Добавьте расписание, чтобы продолжить работу с сериями.
              </p>
            </div>
          ) : isSeriesLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Загрузка серий...</p>
            </div>
          ) : series.length === 0 ? (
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
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString('ru-RU') : '—'}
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
