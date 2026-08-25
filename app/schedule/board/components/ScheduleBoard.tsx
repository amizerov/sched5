'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { ErrorCloud } from '@/components/InfoCloud'
import RoomPicker from '@/components/modals/RoomPicker'
import { useSeriesContext } from '@/app/schedule/SeriesContext'
import { listTimetablesByFaculty, type TimetableRow } from '@/app/schedule/timetable/actions'
import { FACULTY_CHANGED_EVENT, loadFacultyFromSession, type SelectedFaculty } from '@/lib/facultySession'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import {
  deriveScheduleBoardContextOptions,
  EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER,
  filterScheduleBoardData,
  normalizeScheduleBoardContextFilter
} from '@/lib/schedule-board-context'
import {
  loadScheduleBoard,
  moveScheduleBoardEvent,
  placeScheduleBoardUnassignedSeries,
  previewScheduleBoardMove,
  previewScheduleBoardUnassignedSeries
} from '../actions'
import type {
  ScheduleBoardData,
  ScheduleBoardMovePreview,
  ScheduleBoardView
} from '../types'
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
  audienceContexts: [],
  events: [],
  unassignedItems: [],
  unassignedContextAvailable: false,
  unassignedError: null
}

type BoardPlacementTarget = {
  dayOfWeek: number
  pairNumber: number
  startTime: string
  endTime: string
  column: {
    roomId?: number | null
    roomName?: string | null
    audienceId?: number | null
    teacherId?: number | null
  }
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
  const [moving, setMoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isHelpOpen, setIsHelpOpen] = useState(false)
  const [unassignedVisible, setUnassignedVisible] = useState(!presentation)
  const [draggedUnassignedItem, setDraggedUnassignedItem] = useState<
    ScheduleBoardData['unassignedItems'][number] | null
  >(null)
  const [pendingRoomPlacement, setPendingRoomPlacement] = useState<{
    item: ScheduleBoardData['unassignedItems'][number]
    target: BoardPlacementTarget
    view: ScheduleBoardView
  } | null>(null)

  const refresh = useCallback(async (
    selectedFaculty: SelectedFaculty,
    timetable: TimetableRow,
    nextWeek: number | null
  ) => {
    setLoading(true)
    setError(null)
    try {
      const result = await loadScheduleBoard({
        facultyId: selectedFaculty.id,
        timetableId: timetable.id,
        academicYear: timetable.academicYear,
        semester: timetable.semestr,
        week: nextWeek,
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
  }, [])

  const requestedContextFilter = useMemo(() => (
    workingTimetable && seriesContext.timetableId === workingTimetable.id
      ? {
          educationLevelId: seriesContext.educationLevelId ?? seriesContext.typeBusinessId,
          educationFormId: seriesContext.formEducId,
          courseNo: seriesContext.kurs,
          educPlanId: seriesContext.educPlanId
        }
      : EMPTY_SCHEDULE_BOARD_CONTEXT_FILTER
  ), [
    seriesContext.educPlanId,
    seriesContext.educationLevelId,
    seriesContext.formEducId,
    seriesContext.kurs,
    seriesContext.timetableId,
    seriesContext.typeBusinessId,
    workingTimetable
  ])
  const contextFilter = useMemo(
    () => normalizeScheduleBoardContextFilter(data.audienceContexts, requestedContextFilter),
    [data.audienceContexts, requestedContextFilter]
  )
  const contextOptions = useMemo(
    () => deriveScheduleBoardContextOptions(data.audienceContexts, contextFilter),
    [contextFilter, data.audienceContexts]
  )
  const visibleData = useMemo(
    () => filterScheduleBoardData(data, contextFilter),
    [contextFilter, data]
  )

  useEffect(() => {
    if (loading || !workingTimetable || seriesContext.timetableId !== workingTimetable.id) return
    if (
      requestedContextFilter.educationLevelId === contextFilter.educationLevelId
      && requestedContextFilter.educationFormId === contextFilter.educationFormId
      && requestedContextFilter.courseNo === contextFilter.courseNo
      && requestedContextFilter.educPlanId === contextFilter.educPlanId
    ) return
    setSeriesContext({
      educationLevelId: contextFilter.educationLevelId,
      educationLevelName: contextOptions.educationLevels.find((item) => item.id === contextFilter.educationLevelId)?.name ?? null,
      typeBusinessId: contextFilter.educationLevelId,
      typeBusinessName: contextOptions.educationLevels.find((item) => item.id === contextFilter.educationLevelId)?.name ?? null,
      formEducId: contextFilter.educationFormId,
      formEducName: contextOptions.educationForms.find((item) => item.id === contextFilter.educationFormId)?.name ?? null,
      kurs: contextFilter.courseNo,
      educPlanId: contextFilter.educPlanId,
      educPlanName: contextOptions.educPlans.find((item) => item.id === contextFilter.educPlanId)?.name ?? null
    })
  }, [
    contextFilter,
    contextOptions,
    loading,
    requestedContextFilter,
    seriesContext.timetableId,
    setSeriesContext,
    workingTimetable
  ])

  const changeEducationLevel = (id: number | null) => setSeriesContext({
    educationLevelId: id,
    educationLevelName: contextOptions.educationLevels.find((item) => item.id === id)?.name ?? null,
    typeBusinessId: id,
    typeBusinessName: contextOptions.educationLevels.find((item) => item.id === id)?.name ?? null,
    formEducId: null,
    formEducName: null,
    kurs: null,
    educPlanId: null,
    educPlanName: null
  })
  const changeEducationForm = (id: number | null) => setSeriesContext({
    formEducId: id,
    formEducName: contextOptions.educationForms.find((item) => item.id === id)?.name ?? null,
    kurs: null,
    educPlanId: null,
    educPlanName: null
  })
  const changeCourse = (id: number | null) => setSeriesContext({
    kurs: id,
    educPlanId: null,
    educPlanName: null
  })
  const changeEducPlan = (id: number | null) => setSeriesContext({
    educPlanId: id,
    educPlanName: contextOptions.educPlans.find((item) => item.id === id)?.name ?? null
  })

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
                educationLevelId: null,
                educationLevelName: null,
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

  const handleMoveEvent = async (
    event: ScheduleBoardData['events'][number],
    target: {
      dayOfWeek: number
      pairNumber: number
      startTime: string
      endTime: string
      column: { roomId?: number | null; roomName?: string | null }
    }
  ) => {
    if (!faculty || !workingTimetable || moving) return

    const sameTime =
      event.dayOfWeek === target.dayOfWeek
      && event.pairNumber === target.pairNumber
      && event.startTime === target.startTime
      && event.endTime === target.endTime
    const nextRoomId = view === 'rooms' ? (target.column.roomId ?? null) : event.roomId
    const nextRoomName = view === 'rooms' ? (target.column.roomName ?? null) : event.roomName
    const sameRoom =
      view !== 'rooms'
      || ((event.roomId ?? null) === nextRoomId
        && String(event.roomName ?? '').trim() === String(nextRoomName ?? '').trim())

    if (sameTime && sameRoom) return

    setMoving(true)
    setError(null)
    try {
      const result = await moveScheduleBoardEvent({
        facultyId: faculty.id,
        timetableId: workingTimetable.id,
        view,
        seriesId: event.seriesId,
        seriesSlotId: event.seriesSlotId,
        scheduleRefs: event.scheduleRefs,
        target: {
          dayOfWeek: target.dayOfWeek,
          pairNumber: target.pairNumber,
          startTime: target.startTime,
          endTime: target.endTime,
          roomId: nextRoomId,
          roomName: nextRoomName
        }
      })
      if (!result.success) {
        setError(result.message)
        return
      }
      await refresh(faculty, workingTimetable, week)
    } catch (moveError) {
      console.error('Failed to move schedule board event', moveError)
      setError(moveError instanceof Error ? moveError.message : 'Не удалось перенести занятие в шахматке')
    } finally {
      setMoving(false)
    }
  }

  const handlePreviewMove = async (
    event: ScheduleBoardData['events'][number],
    target: {
      dayOfWeek: number
      pairNumber: number
      startTime: string
      endTime: string
      column: { roomId?: number | null; roomName?: string | null }
    }
  ) => {
    if (!faculty || !workingTimetable) {
      return { allowed: false, message: 'Рабочее расписание не выбрано.', alternatives: [] }
    }

    const sameTime =
      event.dayOfWeek === target.dayOfWeek
      && event.pairNumber === target.pairNumber
      && event.startTime === target.startTime
      && event.endTime === target.endTime
    const nextRoomId = view === 'rooms' ? (target.column.roomId ?? null) : event.roomId
    const nextRoomName = view === 'rooms' ? (target.column.roomName ?? null) : event.roomName
    const sameRoom =
      view !== 'rooms'
      || ((event.roomId ?? null) === nextRoomId
        && String(event.roomName ?? '').trim() === String(nextRoomName ?? '').trim())

    if (sameTime && sameRoom) {
      return { allowed: false, message: 'Занятие уже находится в этой ячейке.', alternatives: [] }
    }

    return previewScheduleBoardMove({
      facultyId: faculty.id,
      timetableId: workingTimetable.id,
      view,
      seriesId: event.seriesId,
      seriesSlotId: event.seriesSlotId,
      scheduleRefs: event.scheduleRefs,
      alternativeSlots: data.timeSlots,
      target: {
        dayOfWeek: target.dayOfWeek,
        pairNumber: target.pairNumber,
        startTime: target.startTime,
        endTime: target.endTime,
        roomId: nextRoomId,
        roomName: nextRoomName
      }
    }) satisfies Promise<ScheduleBoardMovePreview>
  }

  const handlePreviewPlaceSeries = async (
    item: ScheduleBoardData['unassignedItems'][number],
    target: BoardPlacementTarget
  ) => {
    if (!faculty || !workingTimetable) {
      return { allowed: false, message: 'Рабочее расписание не выбрано.', alternatives: [] }
    }

    return previewScheduleBoardUnassignedSeries({
      facultyId: faculty.id,
      timetableId: workingTimetable.id,
      view,
      seriesId: item.seriesId,
      target: {
        dayOfWeek: target.dayOfWeek,
        pairNumber: target.pairNumber,
        startTime: target.startTime,
        endTime: target.endTime,
        roomId: target.column.roomId ?? item.roomId,
        roomName: target.column.roomName ?? item.roomName,
        audienceId: target.column.audienceId,
        teacherId: target.column.teacherId
      }
    }) satisfies Promise<ScheduleBoardMovePreview>
  }

  const executePlaceSeries = async (
    item: ScheduleBoardData['unassignedItems'][number],
    target: BoardPlacementTarget,
    placementView: ScheduleBoardView
  ) => {
    if (!faculty || !workingTimetable || moving) return
    setMoving(true)
    setDraggedUnassignedItem(null)
    setError(null)
    try {
      const result = await placeScheduleBoardUnassignedSeries({
        facultyId: faculty.id,
        timetableId: workingTimetable.id,
        view: placementView,
        seriesId: item.seriesId,
        target: {
          dayOfWeek: target.dayOfWeek,
          pairNumber: target.pairNumber,
          startTime: target.startTime,
          endTime: target.endTime,
          roomId: target.column.roomId,
          roomName: target.column.roomName,
          audienceId: target.column.audienceId,
          teacherId: target.column.teacherId
        }
      })
      if (!result.success) {
        setError(result.message)
        return
      }
      await refresh(faculty, workingTimetable, week)
    } catch (placeError) {
      console.error('Failed to place unassigned series', placeError)
      setError(placeError instanceof Error ? placeError.message : 'Не удалось разместить серию в шахматке')
    } finally {
      setMoving(false)
    }
  }

  const handlePlaceSeries = (
    item: ScheduleBoardData['unassignedItems'][number],
    target: BoardPlacementTarget
  ) => {
    const roomId = Number(target.column.roomId ?? item.roomId)
    if (Number.isSafeInteger(roomId) && roomId > 0) {
      return executePlaceSeries(item, {
        ...target,
        column: {
          ...target.column,
          roomId,
          roomName: target.column.roomName ?? item.roomName
        }
      }, view)
    }
    setPendingRoomPlacement({ item, target, view })
  }

  const handlePlacementRoomSelect = (room: { id?: string | number; value: string }) => {
    const pending = pendingRoomPlacement
    if (!pending) return
    const roomId = Number(room.id)
    if (!Number.isSafeInteger(roomId) || roomId <= 0) {
      setError('Не удалось определить выбранную аудиторию.')
      return
    }
    setPendingRoomPlacement(null)
    void executePlaceSeries(pending.item, {
      ...pending.target,
      column: {
        ...pending.target.column,
        roomId,
        roomName: String(room.value ?? '').trim() || null
      }
    }, pending.view)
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
        contextFilter={contextFilter}
        contextOptions={contextOptions}
        unassignedCount={visibleData.unassignedItems.length}
        unassignedVisible={unassignedVisible}
        onViewChange={setView}
        onWeekChange={changeWeek}
        onEducationLevelChange={changeEducationLevel}
        onEducationFormChange={changeEducationForm}
        onCourseChange={changeCourse}
        onEducPlanChange={changeEducPlan}
        onToggleUnassigned={() => setUnassignedVisible((visible) => !visible)}
      />

      <div className="flex min-h-0 flex-1">
        {!presentation && unassignedVisible && faculty && workingTimetable ? (
          <ScheduleBoardUnassignedPanel
            items={visibleData.unassignedItems}
            contextAvailable={data.unassignedContextAvailable}
            error={data.unassignedError}
            onDragStart={setDraggedUnassignedItem}
            onDragEnd={() => setDraggedUnassignedItem(null)}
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
            audiences={visibleData.audiences}
            events={visibleData.events}
            unassignedItems={visibleData.unassignedItems}
            draggedUnassignedItem={draggedUnassignedItem}
            timeSlots={data.timeSlots}
            view={view}
            presentation={presentation}
            onPreviewMove={handlePreviewMove}
            onMoveEvent={handleMoveEvent}
            onPreviewPlaceSeries={handlePreviewPlaceSeries}
            onPlaceSeries={handlePlaceSeries}
          />
        )}
      </div>

      {loading || moving ? (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-white/55 backdrop-blur-[1px]">
          <div className="rounded-lg border border-[#d7e0e9] bg-white px-5 py-3 text-sm font-medium text-[#334155] shadow-lg">
            {moving ? 'Перенос занятия…' : 'Загрузка шахматки…'}
          </div>
        </div>
      ) : null}
      <ScheduleBoardHelpDialog open={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      <RoomPicker
        isOpen={Boolean(pendingRoomPlacement)}
        onClose={() => setPendingRoomPlacement(null)}
        onSelect={handlePlacementRoomSelect}
        facultyId={faculty?.id}
      />
    </section>
  )
}
