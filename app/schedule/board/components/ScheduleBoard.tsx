'use client'

import { useCallback, useEffect, useState } from 'react'

import { ErrorCloud } from '@/components/InfoCloud'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { loadScheduleBoard } from '../actions'
import type { ScheduleBoardData, ScheduleBoardView } from '../types'
import ScheduleBoardGrid from './ScheduleBoardGrid'
import ScheduleBoardHelpDialog from './ScheduleBoardHelpDialog'
import ScheduleBoardToolbar from './ScheduleBoardToolbar'
import ScheduleBoardUnassignedPanel from './ScheduleBoardUnassignedPanel'

const EMPTY_DATA: ScheduleBoardData = {
  selectedAcademicYear: null,
  selectedSemester: null,
  periods: [],
  timeSlots: [],
  audiences: [],
  events: [],
  unassignedItems: [],
  unassignedContextAvailable: false,
  unassignedError: null
}

export default function ScheduleBoard({ presentation }: { presentation: boolean }) {
  const {
    state: seriesContext,
    isHydrated: isSeriesContextHydrated,
    setState: setSeriesContext
  } = useSeriesContext()
  const [faculty, setFaculty] = useState<SelectedFaculty | null>(null)
  const [workingTimetable, setWorkingTimetable] = useState<TimetableRow | null>(null)
  const [data, setData] = useState<ScheduleBoardData>(EMPTY_DATA)
  const [week, setWeek] = useState<number | null>(null)
  const [view, setView] = useState<ScheduleBoardView>('audiences')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [unassignedVisible, setUnassignedVisible] = useState(!presentation)

  const refresh = useCallback(async (
    selectedFaculty: SelectedFaculty,
    timetable: TimetableRow,
    nextWeek: number | null
  ) => {
    setLoading(true)
    setError(null)
    try {
      const contextMatchesTimetable = seriesContext.timetableId === timetable.id
      const result = await loadScheduleBoard({
        facultyId: selectedFaculty.id,
        timetableId: timetable.id,
        academicYear: timetable.academicYear,
        semester: timetable.semestr,
        week: nextWeek,
        educPlanId: contextMatchesTimetable ? seriesContext.educPlanId : null,
        academicYearStart: contextMatchesTimetable ? seriesContext.academicYearStart : null,
        course: contextMatchesTimetable ? seriesContext.kurs : null,
        timetableName: timetable.name,
        facultyName: selectedFaculty.name
      })
      setData(result)
      setWeek(nextWeek)
    } catch (loadError) {
      console.error('Failed to load schedule board', loadError)
      setData(EMPTY_DATA)
      setError(loadError instanceof Error ? loadError.message : 'Не удалось загрузить шахматку')
    } finally {
      setLoading(false)
    }
  }, [
    seriesContext.academicYearStart,
    seriesContext.educPlanId,
    seriesContext.kurs,
    seriesContext.timetableId
  ])

  useEffect(() => {
    const openHelp = () => setIsHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  useEffect(() => {
    if (!isSeriesContextHydrated) return

    let cancelled = false

    const loadFaculty = async () => {
      const selectedFaculty = loadFacultyFromSession()
      if (cancelled) return
      setFaculty(selectedFaculty)
      setWorkingTimetable(null)
      setData(EMPTY_DATA)

      if (selectedFaculty) {
        setLoading(true)
        const timetableResult = await listTimetablesByFaculty(selectedFaculty.id)
        if (cancelled) return
        if (!timetableResult.success) {
          setError(timetableResult.message)
          setLoading(false)
          return
        }
        const selectedWorkingTimetable = timetableResult.rows.find((timetable) => timetable.isWorking) ?? null
        setWorkingTimetable(selectedWorkingTimetable)
        if (selectedWorkingTimetable) {
          const academicYearStart = Number.parseInt(selectedWorkingTimetable.academicYear.slice(0, 4), 10) || null
          const contextChanged =
            seriesContext.timetableId !== selectedWorkingTimetable.id
            || seriesContext.timetableName !== selectedWorkingTimetable.name
            || seriesContext.academicYearStart !== academicYearStart
            || seriesContext.semestr !== selectedWorkingTimetable.semestr

          if (contextChanged) {
            const timetableChanged = seriesContext.timetableId !== selectedWorkingTimetable.id
            setSeriesContext({
              ...(timetableChanged ? {
                source: 'subplan' as const,
                planFlow: null,
                kurs: null,
                formEducId: null,
                formEducName: null,
                typeBusinessId: null,
                typeBusinessName: null,
                educPlanId: null,
                educPlanName: null,
                subPlanId: null,
                subPlanName: null,
                subPlanNumber: null,
                studentCount: null,
                subjectId: null,
                subjectName: null,
                lessonTypeId: null,
                lessonTypeName: null,
                compTermId: null,
                hoursPerWeek: null,
                weeksCount: null,
                totalHours: null,
                defaultPrepodId: null,
                defaultPrepodName: null,
                defaultPrepodLoadKey: null
              } : {}),
              faculty: selectedFaculty,
              academicYearStart,
              semestr: selectedWorkingTimetable.semestr,
              timetableId: selectedWorkingTimetable.id,
              timetableName: selectedWorkingTimetable.name
            })
          }
          await refresh(selectedFaculty, selectedWorkingTimetable, null)
        } else {
          setLoading(false)
        }
      }
      else {
        setLoading(false)
      }
    }

    void loadFaculty()
    const handleContextChange = () => void loadFaculty()
    window.addEventListener(FACULTY_CHANGED_EVENT, handleContextChange)
    window.addEventListener('storage', handleContextChange)
    return () => {
      cancelled = true
      window.removeEventListener(FACULTY_CHANGED_EVENT, handleContextChange)
      window.removeEventListener('storage', handleContextChange)
    }
  }, [
    isSeriesContextHydrated,
    refresh,
    seriesContext.academicYearStart,
    seriesContext.semestr,
    seriesContext.timetableId,
    seriesContext.timetableName,
    setSeriesContext
  ])

  const changeWeek = (nextWeek: number | null) => {
    if (!faculty || !workingTimetable) return
    setWeek(nextWeek)
    void refresh(faculty, workingTimetable, nextWeek)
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
        timetableName={workingTimetable?.name ?? ''}
        view={view}
        week={week}
        loading={loading}
        unassignedCount={data.unassignedItems.length}
        unassignedVisible={unassignedVisible}
        onViewChange={setView}
        onWeekChange={changeWeek}
        onToggleUnassigned={() => setUnassignedVisible((visible) => !visible)}
      />

      <div className="flex min-h-0 flex-1">
        {!presentation && unassignedVisible && faculty && workingTimetable ? (
          <ScheduleBoardUnassignedPanel
            items={data.unassignedItems}
            contextAvailable={data.unassignedContextAvailable}
            error={data.unassignedError}
            timetableId={workingTimetable.id}
          />
        ) : null}

        {!faculty ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-[#64748b]">Выберите факультет в шапке приложения.</div>
        ) : !workingTimetable ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-8 text-center text-[#64748b]">
            <div>
              <div className="font-semibold text-[#334155]">Рабочее расписание не назначено</div>
              <div className="mt-1">Назначьте его в разделе «Расписания». Год и семестр шахматка возьмёт из самого расписания.</div>
            </div>
          </div>
        ) : (
          <ScheduleBoardGrid
            audiences={data.audiences}
            events={data.events}
            timeSlots={data.timeSlots}
            view={view}
            presentation={presentation}
          />
        )}
      </div>

      {loading ? (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
          <div className="rounded-lg border border-[#d7e0e9] bg-white px-5 py-3 text-sm font-medium text-[#334155] shadow-lg">Загрузка шахматки…</div>
        </div>
      ) : null}
      <ScheduleBoardHelpDialog open={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </section>
  )
}
