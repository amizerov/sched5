'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import {
  listTimetablesByFaculty,
  type TimetableRow
} from './actions'

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => b.localeCompare(a, 'ru'))
}

export default function TimetableListPage() {
  const router = useRouter()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
  const [rows, setRows] = useState<TimetableRow[]>([])
  const [isLoadingList, setIsLoadingList] = useState(false)

  const [yearFilter, setYearFilter] = useState<string>('')
  const [semesterFilter, setSemesterFilter] = useState<string>('')
  const [planFilter, setPlanFilter] = useState<string>('')

  useEffect(() => {
    const faculty = loadFacultyFromSession()
    setSelectedFaculty(faculty)
    setIsLoadingFaculty(false)
  }, [])

  const refresh = () => {
    if (!selectedFaculty) return
    setIsLoadingList(true)
    listTimetablesByFaculty(selectedFaculty.id)
      .then((data) => {
        setRows(data || [])
      })
      .catch((e) => {
        console.error('Failed to load timetables', e)
        setRows([])
      })
      .finally(() => setIsLoadingList(false))
  }

  useEffect(() => {
    if (!selectedFaculty) return
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedFaculty])

  const availableYears = useMemo(() => uniqueSorted(rows.map((r) => r.academicYear)), [rows])
  const availableSemesters = useMemo(() => uniqueSorted(rows.map((r) => r.periodName)), [rows])
  const availablePlans = useMemo(() => {
    const map = new Map<string, string>()
    rows.forEach((r) => {
      const value = r.educPlanId != null ? String(r.educPlanId) : '__none__'
      const label = r.educPlanName || 'Без учебного плана'
      if (!map.has(value)) map.set(value, label)
    })
    return Array.from(map.entries())
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ru'))
  }, [rows])

  useEffect(() => {
    if (!availableYears.length) return
    if (!yearFilter) setYearFilter(availableYears[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableYears])

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (yearFilter && r.academicYear !== yearFilter) return false
      if (semesterFilter && r.periodName !== semesterFilter) return false
      if (planFilter) {
        const rowPlanValue = r.educPlanId != null ? String(r.educPlanId) : '__none__'
        if (rowPlanValue !== planFilter) return false
      }
      return true
    })
  }, [rows, yearFilter, semesterFilter, planFilter])

  const openTimetable = (id: number) => {
    router.push(`/schedule/timetable/${id}`)
  }

  if (isLoadingFaculty) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Загрузка...</p>
        </div>
      </div>
    )
  }

  if (!selectedFaculty) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="max-w-2xl mx-auto">
          <div className="text-center py-12">
            <div className="text-6xl mb-4">🏛️</div>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Факультет не выбран</h2>
            <p className="text-gray-600 mb-6">Для работы с расписаниями нужно выбрать факультет</p>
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
        <div className="mb-4">
          <Link href="/schedule" className="text-gray-600 hover:text-gray-900 flex items-center mb-2">
            ← Вернуться к главной
          </Link>
        </div>

        <div className="flex justify-between items-start mb-6 w-full">
          <div className="flex-1 w-full">
            <h1 className="text-3xl font-bold text-gray-900">Расписания</h1>
            <div className="mt-2 text-sm text-gray-600">
              <span className="font-medium">{selectedFaculty.name}</span>
              <span className="ml-2">(NFirm: {selectedFaculty.id})</span>
            </div>

            <div className="mt-4 flex flex-wrap items-end gap-3 w-full">
              <div className="flex flex-wrap items-end gap-3 flex-1 min-w-[320px]">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Учебный год</label>
                  <select
                    className="px-3 py-2 border rounded-md bg-white text-sm min-w-[200px]"
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    disabled={isLoadingList}
                  >
                    <option value="">Все</option>
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Семестр</label>
                  <select
                    className="px-3 py-2 border rounded-md bg-white text-sm min-w-[200px]"
                    value={semesterFilter}
                    onChange={(e) => setSemesterFilter(e.target.value)}
                    disabled={isLoadingList}
                  >
                    <option value="">Все</option>
                    {availableSemesters.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Учебный план</label>
                  <select
                    className="px-3 py-2 border rounded-md bg-white text-sm min-w-[200px]"
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value)}
                    disabled={isLoadingList}
                  >
                    <option value="">Все</option>
                    {availablePlans.map((plan) => (
                      <option key={plan.value} value={plan.value}>
                        {plan.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2 ml-auto">
                <Link
                  href="/educplans"
                  className="px-4 py-2 border border-blue-200 text-blue-700 font-medium rounded-md hover:bg-blue-50 transition-colors whitespace-nowrap"
                >
                  Учебные планы
                </Link>
                <button
                  onClick={() => router.push('/schedule/timetable/new')}
                  className="px-4 py-2 bg-blue-600 text-white font-medium rounded-md hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  Создать расписание
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-md overflow-hidden">
          {isLoadingList ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
              <p className="text-gray-600">Загрузка расписаний...</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="text-center py-12">
              <div className="text-6xl mb-4">🗓️</div>
              <h3 className="text-xl font-medium text-gray-900 mb-2">Нет расписаний</h3>
              <p className="text-gray-500">Создайте расписание для выбранного факультета, года и семестра.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Название</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Год / семестр</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Период</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Статус</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Создано</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredRows.map((t) => (
                    <tr
                      key={t.id}
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() => openTimetable(t.id)}
                    >
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">{t.name}</div>
                        <div className="text-xs text-gray-500">ID: {t.id}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{t.academicYear}</div>
                        <div className="text-sm text-gray-500">{t.periodName}</div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {t.startDate} — {t.endDate}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">
                          {t.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {t.createdAt ? new Date(t.createdAt).toLocaleDateString('ru-RU') : '—'}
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
