'use client'

import { useCallback, useEffect, useState } from 'react'

import { ErrorCloud } from '@/components/InfoCloud'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { loadScheduleBoard } from '../actions'
import type { ScheduleBoardData } from '../types'
import ScheduleBoardGrid from './ScheduleBoardGrid'
import ScheduleBoardToolbar from './ScheduleBoardToolbar'

const EMPTY_DATA: ScheduleBoardData = {
  selectedAcademicYear: null,
  selectedSemester: null,
  periods: [],
  timeSlots: [],
  audiences: [],
  events: []
}

export default function ScheduleBoard({ presentation }: { presentation: boolean }) {
  const { state: seriesContext, isHydrated: isSeriesContextHydrated } = useSeriesContext()
  const [faculty, setFaculty] = useState<SelectedFaculty | null>(null)
  const [data, setData] = useState<ScheduleBoardData>(EMPTY_DATA)
  const [academicYear, setAcademicYear] = useState('')
  const [semester, setSemester] = useState<1 | 2>(1)
  const [week, setWeek] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (
    selectedFaculty: SelectedFaculty,
    timetableId: number,
    next: { academicYear?: string | null; semester?: 1 | 2 | null; week?: number | null }
  ) => {
    setLoading(true)
    setError(null)
    try {
      const result = await loadScheduleBoard({
        facultyId: selectedFaculty.id,
        timetableId,
        academicYear: next.academicYear,
        semester: next.semester,
        week: next.week
      })
      setData(result)
      setAcademicYear(result.selectedAcademicYear ?? next.academicYear ?? '')
      setSemester(result.selectedSemester ?? next.semester ?? 1)
      setWeek(next.week ?? null)
    } catch (loadError) {
      console.error('Failed to load schedule board', loadError)
      setData(EMPTY_DATA)
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить шахматку')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isSeriesContextHydrated) return

    const loadFaculty = () => {
      const selectedFaculty = loadFacultyFromSession()
      setFaculty(selectedFaculty)
      if (selectedFaculty && seriesContext.timetableId) {
        void refresh(selectedFaculty, seriesContext.timetableId, { academicYear: null, semester: null, week: null })
      }
      else {
        setData(EMPTY_DATA)
        setLoading(false)
      }
    }

    loadFaculty()
    window.addEventListener(FACULTY_CHANGED_EVENT, loadFaculty)
    window.addEventListener('storage', loadFaculty)
    return () => {
      window.removeEventListener(FACULTY_CHANGED_EVENT, loadFaculty)
      window.removeEventListener('storage', loadFaculty)
    }
  }, [isSeriesContextHydrated, refresh, seriesContext.timetableId])

  const changeAcademicYear = (nextYear: string) => {
    if (!faculty || !seriesContext.timetableId) return
    const matchingSemester = data.periods.find((period) => period.academicYear === nextYear)?.semester ?? 1
    setAcademicYear(nextYear)
    setSemester(matchingSemester)
    void refresh(faculty, seriesContext.timetableId, { academicYear: nextYear, semester: matchingSemester, week })
  }

  const changeSemester = (nextSemester: 1 | 2) => {
    if (!faculty || !seriesContext.timetableId) return
    setSemester(nextSemester)
    void refresh(faculty, seriesContext.timetableId, { academicYear, semester: nextSemester, week })
  }

  const changeWeek = (nextWeek: number | null) => {
    if (!faculty || !seriesContext.timetableId) return
    setWeek(nextWeek)
    void refresh(faculty, seriesContext.timetableId, { academicYear, semester, week: nextWeek })
  }

  return (
    <section className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#eef3f7] ${presentation ? 'text-[15px]' : ''}`}>
      <ErrorCloud
        isVisible={Boolean(error)}
        message={error ?? ''}
        onClose={() => setError(null)}
      />
      <ScheduleBoardToolbar
        presentation={presentation}
        facultyName={faculty?.name ?? ''}
        periods={data.periods}
        academicYear={academicYear}
        semester={semester}
        week={week}
        loading={loading}
        onAcademicYearChange={changeAcademicYear}
        onSemesterChange={changeSemester}
        onWeekChange={changeWeek}
      />

      {!faculty ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-[#64748b]">Выберите факультет в шапке приложения.</div>
      ) : !seriesContext.timetableId ? (
        <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-[#64748b]">Выберите расписание в разделе «Расписания».</div>
      ) : (
        <ScheduleBoardGrid audiences={data.audiences} events={data.events} timeSlots={data.timeSlots} presentation={presentation} />
      )}

      {loading ? (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
          <div className="rounded-lg border border-[#d7e0e9] bg-white px-5 py-3 text-sm font-medium text-[#334155] shadow-lg">Загрузка шахматки…</div>
        </div>
      ) : null}
    </section>
  )
}
