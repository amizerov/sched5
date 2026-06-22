'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import FacultyPicker from '@/components/modals/FacultyPicker'
import { Faculty } from '@/app/groups/actions'
import { loadFacultyFromSession, saveFacultyToSession, type SelectedFaculty } from '@/lib/facultySession'
import {
  listTimetablesByFaculty,
  type Semestr,
  type TimetableRow
} from './actions'

const SEMESTER_OPTIONS = ['Осенний', 'Весенний'] as const

function semestrLabel(s: Semestr): string {
  return s === 1 ? 'Осенний' : 'Весенний'
}

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => b.localeCompare(a, 'ru'))
}

function AppHeader() {
  return (
    <header className="border-b border-[#e2e8f0] bg-white">
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between px-4">
        <div className="flex min-w-0 items-center gap-7">
          <Link href="/schedule/timetable" className="flex min-w-0 items-center gap-3 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2">
            <img
              src="/images/logo/znak-NIVC-110x100.jpg"
              alt="Логотип НИВЦ МГУ"
              className="h-10 w-11 object-contain"
            />
            <span className="hidden min-w-0 text-sm font-semibold leading-5 text-black sm:block">
              АИС &quot;Расписание&quot;
            </span>
          </Link>

          <nav className="flex items-center gap-1 text-sm font-medium">
            <span
              aria-current="page"
              className="rounded-md bg-[#3b7fb3]/12 px-3 py-2 text-[#2f6f9f]"
            >
              Главная
            </span>
            <Link
              href="/schedule/audiences"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Группы
            </Link>
            <Link
              href="/audfond"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Аудитории
            </Link>
            <Link
              href="/educplans"
              className="rounded-md px-3 py-2 text-[#475569] transition-colors hover:bg-[#f1f5f9] hover:text-[#020817] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Учебные планы
            </Link>
          </nav>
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

export default function TimetableListPage() {
  const router = useRouter()
  const [selectedFaculty, setSelectedFaculty] = useState<SelectedFaculty | null>(null)
  const [isFacultyModalOpen, setIsFacultyModalOpen] = useState(false)
  const [isLoadingFaculty, setIsLoadingFaculty] = useState(true)
  const [rows, setRows] = useState<TimetableRow[]>([])
  const [isLoadingList, setIsLoadingList] = useState(false)

  const [yearFilter, setYearFilter] = useState<string>('')
  const [semesterFilter, setSemesterFilter] = useState<'' | Semestr>('')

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

  useEffect(() => {
    if (!availableYears.length) return
    if (!yearFilter) setYearFilter(availableYears[0])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableYears])

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (yearFilter && r.academicYear !== yearFilter) return false
      if (semesterFilter && r.semestr !== semesterFilter) return false
      return true
    })
  }, [rows, yearFilter, semesterFilter])

  const openTimetable = (id: number) => {
    router.push(`/schedule/timetable/${id}`)
  }

  const handleFacultySelect = (faculty: Faculty) => {
    saveFacultyToSession(faculty)
    setSelectedFaculty({ id: faculty.Nfirm, name: faculty.Firm_Name })
    setYearFilter('')
    setSemesterFilter('')
    setRows([])
    setIsFacultyModalOpen(false)
  }

  if (isLoadingFaculty) {
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#020817]">
        <AppHeader />
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="text-center">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
            <p className="text-sm text-[#64748b]">Загрузка...</p>
          </div>
        </main>
        <AppFooter />
      </div>
    )
  }

  if (!selectedFaculty) {
    return (
      <div className="flex min-h-screen flex-col bg-white text-[#020817]">
        <AppHeader />
        <main className="mx-auto flex w-full max-w-[1120px] flex-1 items-center justify-center px-4 py-12">
          <section className="w-full max-w-[448px] rounded-lg border border-[#e2e8f0] bg-white px-6 py-6 text-center shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
            <h2 className="text-2xl font-bold leading-8 text-black">Факультет не выбран</h2>
            <p className="mt-2 text-sm leading-5 text-[#64748b]">Для работы с расписаниями нужно выбрать факультет</p>
            <Link
              href="/schedule"
              className="mt-6 inline-flex h-10 items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
            >
              Выбрать факультет
            </Link>
          </section>
        </main>
        <AppFooter />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-8">
        <div className="mb-6 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm font-medium leading-5 text-[#3b7fb3]">Расписания факультета</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm leading-5 text-[#64748b]">
              <button
                type="button"
                onClick={() => setIsFacultyModalOpen(true)}
                className="cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-2.5 py-1 text-sm font-semibold text-[#020817] shadow-sm transition-colors hover:bg-[#f8fafc] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
                title="Сменить факультет"
              >
                {selectedFaculty.name}
              </button>
              <span>NFirm: {selectedFaculty.id}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.push('/schedule/timetable/new')}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#326f9d] focus:outline-none focus:ring-2 focus:ring-[#3b82b6] focus:ring-offset-2"
          >
            Создать расписание
          </button>
        </div>

        <section className="mb-6 rounded-lg border border-[#e2e8f0] bg-white px-5 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="flex w-full items-center gap-3 md:max-w-[360px]">
              <label className="shrink-0 text-sm font-semibold text-black">Учебный год</label>
              <select
                className="h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100"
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

            <div className="flex w-full items-center gap-3 md:max-w-[300px]">
              <label className="shrink-0 text-sm font-semibold text-black">Семестр</label>
              <select
                className="h-10 w-full cursor-pointer rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm text-[#020817] shadow-sm transition-colors focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/25 disabled:cursor-not-allowed disabled:bg-gray-100"
                value={semesterFilter === '' ? '' : String(semesterFilter)}
                onChange={(e) => {
                  const v = Number.parseInt(e.target.value, 10)
                  setSemesterFilter(v === 1 ? 1 : v === 2 ? 2 : '')
                }}
                disabled={isLoadingList}
              >
                <option value="">Все</option>
                <option value="1">{SEMESTER_OPTIONS[0]}</option>
                <option value="2">{SEMESTER_OPTIONS[1]}</option>
              </select>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.06)]">
          {isLoadingList ? (
            <div className="py-12 text-center">
              <div className="mx-auto mb-3 h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]"></div>
              <p className="text-sm text-[#64748b]">Загрузка расписаний...</p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <h3 className="text-xl font-semibold text-black">Нет расписаний</h3>
              <p className="mt-2 text-sm leading-5 text-[#64748b]">Создайте расписание для выбранного факультета, года и семестра.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-[#e2e8f0] bg-[#f8fafc]">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Название</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Год / семестр</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Статус</th>
                    <th className="px-6 py-3 text-left text-xs font-semibold uppercase text-[#64748b]">Создано</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0] bg-white">
                  {filteredRows.map((t) => (
                    <tr
                      key={t.id}
                      className="cursor-pointer transition-colors hover:bg-[#f8fafc]"
                      onClick={() => openTimetable(t.id)}
                    >
                      <td className="px-6 py-4">
                        <div className="text-sm font-semibold text-[#020817]">{t.name}</div>
                        <div className="mt-1 text-xs text-[#64748b]">ID: {t.id}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-[#020817]">{t.academicYear}</div>
                        <div className="text-sm text-[#64748b]">{semestrLabel(t.semestr)}</div>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <span className="inline-flex rounded-full bg-[#f1f5f9] px-2 py-1 text-xs font-semibold text-[#334155]">
                          {t.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-[#64748b]">
                        {t.createdAt ? new Date(t.createdAt).toLocaleDateString('ru-RU') : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
      <FacultyPicker
        isOpen={isFacultyModalOpen}
        onClose={() => setIsFacultyModalOpen(false)}
        onSelect={handleFacultySelect}
        selectedFacName={selectedFaculty.name}
      />
      <AppFooter />
    </div>
  )
}
