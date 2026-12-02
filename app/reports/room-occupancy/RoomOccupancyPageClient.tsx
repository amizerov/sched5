'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Download, Link2, Maximize2, Minimize2, RefreshCw, Search } from 'lucide-react'

import AppShell from '@/components/AppShell'
import { OperationMessageCloud } from '@/components/InfoCloud'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { selectMaximumCapacity, selectMinimumCapacity } from '@/lib/room-occupancy-capacity-range'
import { groupLessonsForParityDisplay, sortRoomColumnsByCapacity } from '@/lib/room-occupancy-grid'
import { ROOM_OCCUPANCY_LESSON_TONE_LEGEND, roomOccupancyLessonTone } from '@/lib/room-occupancy-lesson-tone'
import {
  defaultOccupancyWeek,
  lessonOccursInOccupancyWeek,
  occupancyPoolLabel,
  occupancyWeekStart
} from '@/lib/room-occupancy-period'
import {
  buildScheduleBoardLaneLayout,
  buildScheduleBoardTimeline,
  scheduleBoardTimeGeometry
} from '@/lib/schedule-board-absolute-layout'
import {
  loadRoomOccupancyData,
  type RoomOccupancyBellSlot,
  type RoomOccupancyBuilding,
  type RoomOccupancyDataResult,
  type RoomOccupancyLesson,
  type RoomOccupancyLessonActionResult,
  type RoomOccupancyRoom,
  type RoomOccupancyRoomBindingActionResult
} from './actions'
import LessonEditorDialog, { type LessonEditorTarget } from './LessonEditorDialog'
import FreeRoomSearchDialog from './FreeRoomSearchDialog'
import RoomBindingDialog from './RoomBindingDialog'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
const BELL_SCHEMA_STORAGE_KEY = 'sched5.room-occupancy.bell-schema-id'
type RoomColumn = {
  key: string
  roomId: number | null
  name: string
  capacity: number | null
  buildingId: number | null
  sourceRoomText: string | null
  unresolvedLessonCount: number
}

function roomKey(lesson: Pick<RoomOccupancyLesson, 'roomId' | 'roomText'>): string {
  return lesson.roomId == null
    ? `text:${lesson.roomText.trim().toLocaleLowerCase('ru-RU')}`
    : `id:${lesson.roomId}`
}

function buildingKey(buildingId: number | null): string {
  return buildingId == null ? 'unknown' : String(buildingId)
}

function buildingLabel(building: RoomOccupancyBuilding | undefined, id: string): string {
  if (!building) return id === 'unknown' ? 'Не определено' : `Не найдено в lk · #${id}`
  const shortName = building.shortName && building.shortName !== building.name ? ` (${building.shortName})` : ''
  return `${building.campusName ? `${building.campusName} · ` : ''}${building.name}${shortName}`
}

function campusKey(building: RoomOccupancyBuilding | undefined): string {
  const name = building?.campusName.trim()
  return name ? `name:${name}` : 'unknown'
}

function campusLabel(key: string): string {
  return key === 'unknown' ? 'Не определён' : key.slice('name:'.length)
}

function dayRoomKey(dayOfWeek: number, columnKey: string): string {
  return `${dayOfWeek}\u001f${columnKey}`
}

function roomColumns(lessons: RoomOccupancyLesson[]): RoomColumn[] {
  const columns = new Map<string, RoomColumn>()
  for (const lesson of lessons) {
    const key = roomKey(lesson)
    const current = columns.get(key)
    const nextCapacity = lesson.roomCapacity == null
      ? current?.capacity ?? null
      : Math.max(current?.capacity ?? 0, lesson.roomCapacity)
    columns.set(key, {
      key,
      roomId: lesson.roomId ?? current?.roomId ?? null,
      name: lesson.roomText || current?.name || 'Без названия',
      capacity: nextCapacity,
      buildingId: lesson.buildingId ?? current?.buildingId ?? null,
      sourceRoomText: lesson.roomId == null ? lesson.sourceRoomText : current?.sourceRoomText ?? null,
      unresolvedLessonCount: (current?.unresolvedLessonCount ?? 0) + (lesson.roomId == null ? 1 : 0)
    })
  }
  return sortRoomColumnsByCapacity([...columns.values()])
}

function lessonCourseType(lesson: RoomOccupancyLesson): string {
  return `${lesson.course == null ? 'Курс не указан' : `${lesson.course} курс`} · ${lesson.classTypeText || 'Тип не указан'}`
}

function aisLoadBadge(loadKind: string | undefined): string | null {
  if (!loadKind?.startsWith('АИС ·')) return null
  return loadKind.includes('разовая') ? 'АИС · разовое' : 'АИС'
}

function occupancyDayLabel(weekStart: string, dayOfWeek: number): string {
  const match = weekStart.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + dayOfWeek - 1))
  return `${String(date.getUTCDate()).padStart(2, '0')}.${String(date.getUTCMonth() + 1).padStart(2, '0')}`
}

function readStoredBellSchemaId(): number {
  try {
    const value = Number(window.localStorage.getItem(BELL_SCHEMA_STORAGE_KEY))
    return Number.isSafeInteger(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function storeBellSchemaId(value: number) {
  try {
    window.localStorage.setItem(BELL_SCHEMA_STORAGE_KEY, String(value))
  } catch {
    // Страница продолжает работать, если браузер запретил локальное хранилище.
  }
}

export default function RoomOccupancyPage() {
  const reportRef = useRef<HTMLElement>(null)
  const gridScrollRef = useRef<HTMLDivElement>(null)
  const gridDragRef = useRef<{ pointerId: number; startX: number; startY: number; scrollLeft: number; scrollTop: number; moved: boolean } | null>(null)
  const suppressGridClickUntilRef = useRef(0)
  const [data, setData] = useState<Extract<RoomOccupancyDataResult, { success: true }> | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [bellSchemaId, setBellSchemaId] = useState(0)
  const [selectedPoolId, setSelectedPoolId] = useState(0)
  const [selectedWeekStart, setSelectedWeekStart] = useState('')
  const [selectedFaculty, setSelectedFaculty] = useState('all')
  const [selectedCampus, setSelectedCampus] = useState('all')
  const [selectedBuilding, setSelectedBuilding] = useState('all')
  const [selectedRoom, setSelectedRoom] = useState('all')
  const [minimumCapacity, setMinimumCapacity] = useState(100)
  const [maximumCapacity, setMaximumCapacity] = useState(0)
  const [selectedLessonId, setSelectedLessonId] = useState<number | null>(null)
  const [editorTarget, setEditorTarget] = useState<LessonEditorTarget | null>(null)
  const [bindingTarget, setBindingTarget] = useState<RoomColumn | null>(null)
  const [freeRoomSearchOpen, setFreeRoomSearchOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isGridDragging, setIsGridDragging] = useState(false)
  const [dialogPortalTarget, setDialogPortalTarget] = useState<HTMLElement | null>(null)

  const handleMinimumCapacityChange = (nextMinimum: number) => {
    const nextRange = selectMinimumCapacity(nextMinimum, maximumCapacity)
    setMinimumCapacity(nextRange.minimumCapacity)
    setMaximumCapacity(nextRange.maximumCapacity)
  }

  const handleMaximumCapacityChange = (nextMaximum: number) => {
    const nextRange = selectMaximumCapacity(minimumCapacity, nextMaximum)
    setMinimumCapacity(nextRange.minimumCapacity)
    setMaximumCapacity(nextRange.maximumCapacity)
  }

  const refresh = useCallback(async (loadPoolId?: number | null) => {
    setIsLoading(true)
    const result = await loadRoomOccupancyData(loadPoolId)
    if (!result.success) {
      setData(null)
      setMessage(result.message)
    } else {
      setData(result)
      setSelectedPoolId(result.selectedPool?.id ?? 0)
      setSelectedWeekStart(defaultOccupancyWeek(result.selectedPool?.dateFrom ?? null, result.selectedPool?.dateTo ?? null))
      setSelectedFaculty('all')
      setSelectedCampus('all')
      setSelectedBuilding('all')
      setSelectedRoom('all')
      setSelectedLessonId(null)
      setBellSchemaId((current) => {
        const preferred = current > 0 ? current : readStoredBellSchemaId()
        const next = result.bellSchemas.some((schema) => schema.id === preferred)
          ? preferred
          : result.bellSchemas[0]?.id ?? 0
        if (next > 0) storeBellSchemaId(next)
        return next
      })
    }
    setIsLoading(false)
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    const openHelp = () => setHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  useEffect(() => {
    const updateFullscreenState = () => {
      const reportIsFullscreen = document.fullscreenElement === reportRef.current
      setIsFullscreen(reportIsFullscreen)
      setDialogPortalTarget(reportIsFullscreen && reportRef.current ? reportRef.current : document.body)
    }
    updateFullscreenState()
    document.addEventListener('fullscreenchange', updateFullscreenState)
    return () => document.removeEventListener('fullscreenchange', updateFullscreenState)
  }, [])

  const toggleFullscreen = useCallback(async () => {
    const report = reportRef.current
    if (!report) return
    try {
      if (document.fullscreenElement === report) await document.exitFullscreen()
      else await report.requestFullscreen()
    } catch {
      setMessage('Браузер не разрешил открыть отчёт на весь экран.')
    }
  }, [])

  const activeBellSchema = useMemo(() => data?.bellSchemas.find((schema) => schema.id === bellSchemaId) ?? null, [bellSchemaId, data?.bellSchemas])
  const poolLessons = useMemo(() => (data?.lessons ?? []).filter((lesson) => (
    lessonOccursInOccupancyWeek(lesson, selectedWeekStart, data?.selectedPool?.dateFrom ?? null)
  )), [data?.lessons, data?.selectedPool?.dateFrom, selectedWeekStart])
  const loadsById = useMemo(() => new Map((data?.loads ?? []).map((load) => [load.id, load])), [data?.loads])
  const buildingsById = useMemo(() => new Map((data?.buildings ?? []).map((building) => [building.id, building])), [data?.buildings])
  const handleBuildingChange = useCallback((nextBuildingKey: string) => {
    setSelectedBuilding(nextBuildingKey)
    setSelectedRoom('all')
    if (nextBuildingKey === 'all' || nextBuildingKey === 'unknown') return
    const building = buildingsById.get(Number(nextBuildingKey))
    if (building) setSelectedCampus(campusKey(building))
  }, [buildingsById])

  const faculties = useMemo(() => {
    const values = new Map<number, string>()
    for (const lesson of poolLessons) {
      values.set(lesson.facultyId, loadsById.get(lesson.loadId)?.facultyName || `Факультет #${lesson.facultyId}`)
    }
    return [...values].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
  }, [loadsById, poolLessons])

  const facultyLessons = useMemo(() => poolLessons.filter((lesson) => (
    selectedFaculty === 'all' || String(lesson.facultyId) === selectedFaculty
  )), [poolLessons, selectedFaculty])

  const campuses = useMemo(() => {
    const values = new Set(facultyLessons.map((lesson) => campusKey(lesson.buildingId == null ? undefined : buildingsById.get(lesson.buildingId))))
    return [...values].sort((left, right) => {
      if (left === 'unknown') return 1
      if (right === 'unknown') return -1
      return campusLabel(left).localeCompare(campusLabel(right), 'ru', { numeric: true })
    })
  }, [buildingsById, facultyLessons])

  const campusLessons = useMemo(() => facultyLessons.filter((lesson) => (
    selectedCampus === 'all' || campusKey(lesson.buildingId == null ? undefined : buildingsById.get(lesson.buildingId)) === selectedCampus
  )), [buildingsById, facultyLessons, selectedCampus])

  const buildings = useMemo(() => {
    const values = new Set(campusLessons.map((lesson) => buildingKey(lesson.buildingId)))
    return [...values].sort((left, right) => {
      if (left === 'unknown') return 1
      if (right === 'unknown') return -1
      return buildingLabel(buildingsById.get(Number(left)), left).localeCompare(buildingLabel(buildingsById.get(Number(right)), right), 'ru', { numeric: true })
    })
  }, [buildingsById, campusLessons])

  const buildingLessons = useMemo(() => campusLessons.filter((lesson) => (
    selectedBuilding === 'all' || buildingKey(lesson.buildingId) === selectedBuilding
  )), [campusLessons, selectedBuilding])

  const availableRooms = useMemo(() => roomColumns(buildingLessons).filter((column) => (
    column.capacity == null || (column.capacity >= minimumCapacity && (maximumCapacity === 0 || column.capacity <= maximumCapacity))
  )), [buildingLessons, maximumCapacity, minimumCapacity])

  useEffect(() => {
    if (selectedFaculty !== 'all' && !faculties.some((faculty) => String(faculty.id) === selectedFaculty)) setSelectedFaculty('all')
  }, [faculties, selectedFaculty])

  useEffect(() => {
    if (selectedCampus !== 'all' && !campuses.includes(selectedCampus)) setSelectedCampus('all')
  }, [campuses, selectedCampus])

  useEffect(() => {
    if (selectedBuilding !== 'all' && !buildings.includes(selectedBuilding)) setSelectedBuilding('all')
  }, [buildings, selectedBuilding])

  useEffect(() => {
    if (selectedRoom !== 'all' && !availableRooms.some((column) => column.key === selectedRoom)) setSelectedRoom('all')
  }, [availableRooms, selectedRoom])

  const visibleRooms = useMemo(() => availableRooms.filter((column) => (
    selectedRoom === 'all' || column.key === selectedRoom
  )), [availableRooms, selectedRoom])
  const editorRooms = useMemo(() => {
    const result = new Map<string, Omit<RoomColumn, 'sourceRoomText' | 'unresolvedLessonCount'> & { label?: string; campusName?: string; buildingName?: string }>()
    for (const room of data?.rooms ?? []) {
      const building = buildingsById.get(room.buildingId)
      result.set(`id:${room.id}`, {
        key: `id:${room.id}`,
        roomId: room.id,
        name: room.name,
        label: `Ауд. ${room.name} · ${buildingLabel(building, String(room.buildingId))}`,
        capacity: room.capacity,
        buildingId: room.buildingId,
        campusName: building?.campusName || '',
        buildingName: building?.name || building?.shortName || `Здание #${room.buildingId}`
      })
    }
    for (const room of roomColumns(poolLessons)) {
      const existing = result.get(room.key)
      const building = room.buildingId == null ? undefined : buildingsById.get(room.buildingId)
      result.set(room.key, existing ? { ...existing, capacity: room.capacity ?? existing.capacity } : {
        ...room,
        campusName: building?.campusName || '',
        buildingName: building?.name || building?.shortName || (room.buildingId == null ? 'Не определён' : `Здание #${room.buildingId}`)
      })
    }
    return [...result.values()].sort((left, right) => (left.label || left.name).localeCompare(right.label || right.name, 'ru', { numeric: true }))
  }, [buildingsById, data?.rooms, poolLessons])
  const visibleRoomKeys = useMemo(() => new Set(visibleRooms.map((column) => column.key)), [visibleRooms])
  const visibleLessons = useMemo(() => buildingLessons.filter((lesson) => visibleRoomKeys.has(roomKey(lesson))), [buildingLessons, visibleRoomKeys])
  const bellSlots = useMemo<RoomOccupancyBellSlot[]>(() => activeBellSchema?.slots ?? [], [activeBellSchema])
  const timeline = useMemo(() => buildScheduleBoardTimeline(bellSlots, poolLessons), [bellSlots, poolLessons])
  const dayHeight = Math.max(640, Math.round(timeline.durationMinutes * 0.9))
  const days = useMemo(() => {
    const maximum = Math.max(6, ...poolLessons.map((lesson) => lesson.dayOfWeek))
    return Array.from({ length: Math.min(7, maximum) }, (_, index) => index + 1)
  }, [poolLessons])
  const lessonsByDayRoom = useMemo(() => {
    const cells = new Map<string, RoomOccupancyLesson[]>()
    for (const lesson of visibleLessons) {
      const key = dayRoomKey(lesson.dayOfWeek, roomKey(lesson))
      const current = cells.get(key) ?? []
      current.push(lesson)
      cells.set(key, current)
    }
    return cells
  }, [visibleLessons])

  const activePool = data?.selectedPool ?? null
  const poolIsEditable = activePool?.status === 1
  const showError = useCallback((nextMessage: string) => setMessage(nextMessage), [])
  const handleSaved = useCallback((result: Extract<RoomOccupancyLessonActionResult, { success: true }>) => {
    setEditorTarget(null)
    setMessage(result.message)
    setSelectedLessonId(result.lesson?.id ?? null)
    setData((current) => {
      if (!current) return current
      if (!result.lesson) {
        return { ...current, lessons: current.lessons.filter((lesson) => lesson.id !== result.id) }
      }
      const savedLesson = result.lesson
      const lessonExists = current.lessons.some((lesson) => lesson.id === savedLesson.id)
      return {
        ...current,
        lessons: lessonExists
          ? current.lessons.map((lesson) => lesson.id === savedLesson.id ? savedLesson : lesson)
          : [...current.lessons, savedLesson]
      }
    })
  }, [])

  const handleBindingSaved = useCallback((result: Extract<RoomOccupancyRoomBindingActionResult, { success: true }>) => {
    setBindingTarget(null)
    setSelectedCampus('all')
    setSelectedBuilding('all')
    setSelectedRoom('all')
    setMaximumCapacity(0)
    setMessage(`${result.message} Фильтр максимальной вместимости сброшен.`)
    void refresh()
  }, [refresh])

  const handleRoomCreated = useCallback((room: RoomOccupancyRoom) => {
    setData((current) => {
      if (!current) return current
      const roomExists = current.rooms.some((candidate) => candidate.id === room.id)
      return {
        ...current,
        rooms: roomExists
          ? current.rooms.map((candidate) => candidate.id === room.id ? room : candidate)
          : [...current.rooms, room]
      }
    })
  }, [])

  const handleFreeRoomChoose = useCallback((room: RoomOccupancyRoom, capacity: number | null, searchWindow: { dayOfWeek: number; startTime: string; endTime: string; weekParity: number; startWeek: number | null; endWeek: number | null }, pairNo: number | null, exactDate: string | null) => {
    const editorRoom = editorRooms.find((candidate) => candidate.roomId === room.id)
    if (!editorRoom) {
      setMessage('Не удалось открыть выбранную аудиторию в редакторе.')
      return
    }
    setFreeRoomSearchOpen(false)
    setEditorTarget({
      lesson: null,
      room: { ...editorRoom, capacity },
      dayOfWeek: searchWindow.dayOfWeek,
      startTime: searchWindow.startTime,
      endTime: searchWindow.endTime,
      pairNo,
      weekParity: searchWindow.weekParity,
      startWeek: searchWindow.startWeek,
      endWeek: searchWindow.endWeek,
      exactDate
    })
  }, [editorRooms])

  const handleGridPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    gridDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: event.currentTarget.scrollLeft,
      scrollTop: event.currentTarget.scrollTop,
      moved: false
    }
  }, [])

  const handleGridPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gridDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 6) return
    if (!drag.moved) {
      drag.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      setIsGridDragging(true)
    }
    event.preventDefault()
    event.currentTarget.scrollLeft = drag.scrollLeft - deltaX
    event.currentTarget.scrollTop = drag.scrollTop - deltaY
  }, [])

  const finishGridDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gridDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (drag.moved) {
      suppressGridClickUntilRef.current = Date.now() + 250
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    }
    gridDragRef.current = null
    setIsGridDragging(false)
  }, [])

  const cancelPendingGridDrag = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = gridDragRef.current
    if (drag?.pointerId === event.pointerId && !drag.moved) gridDragRef.current = null
  }, [])

  const suppressClickAfterGridDrag = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (Date.now() >= suppressGridClickUntilRef.current) return
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return (
    <AppShell width="full" showFooter={false} pageClassName="room-occupancy-page" mainClassName="flex min-h-0 flex-col overflow-hidden px-3 pb-4 pt-4">
      <section ref={reportRef} className="room-occupancy-report mx-auto flex min-h-0 w-full max-w-[1900px] flex-1 flex-col gap-3">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[max-content_max-content_max-content_max-content_max-content_max-content_max-content_max-content_max-content_minmax(136px,1fr)]">
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Пул загрузок
              <select disabled={isLoading || !data} className="h-10 min-w-[210px] max-w-[330px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedPoolId} onChange={(event) => { const next = Number(event.target.value); setSelectedPoolId(next); void refresh(next) }}>
                {(data?.pools ?? []).map((pool) => <option key={pool.id} value={pool.id}>{occupancyPoolLabel(pool)}{pool.status === 1 ? ' · активный' : ' · исторический'}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Неделя с
              <input type="date" disabled={isLoading || !data} min={activePool?.dateFrom ? occupancyWeekStart(activePool.dateFrom) : undefined} max={activePool?.dateTo ? occupancyWeekStart(activePool.dateTo) : undefined} className="h-10 w-[145px] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedWeekStart} onChange={(event) => setSelectedWeekStart(occupancyWeekStart(event.target.value))} />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Схема звонков
              <select disabled={isLoading || !data} className="h-10 min-w-[120px] max-w-[170px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={bellSchemaId} onChange={(event) => { const next = Number(event.target.value); setBellSchemaId(next); storeBellSchemaId(next) }}>
                {(data?.bellSchemas ?? []).map((schema) => <option key={schema.id} value={schema.id}>{schema.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Факультет
              <select disabled={isLoading || !data} className="h-10 min-w-[140px] max-w-[230px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedFaculty} onChange={(event) => { setSelectedFaculty(event.target.value); setSelectedCampus('all'); setSelectedBuilding('all'); setSelectedRoom('all') }}>
                <option value="all">Все факультеты</option>
                {faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Кампус
              <select disabled={isLoading || !data} className="h-10 min-w-[110px] max-w-[180px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedCampus} onChange={(event) => { setSelectedCampus(event.target.value); setSelectedBuilding('all'); setSelectedRoom('all') }}>
                <option value="all">Все кампусы</option>
                {campuses.map((key) => <option key={key} value={key}>{campusLabel(key)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Здание
              <select disabled={isLoading || !data} className="h-10 min-w-[120px] max-w-[210px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedBuilding} onChange={(event) => handleBuildingChange(event.target.value)}>
                <option value="all">Все здания</option>
                {buildings.map((key) => <option key={key} value={key}>{key === 'unknown' ? 'Не определено' : buildingsById.get(Number(key))?.name || `Не найдено в lk · #${key}`}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Аудитория
              <select disabled={isLoading || !data} className="h-10 min-w-[125px] max-w-[170px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)}>
                <option value="all">Все аудитории</option>
                {availableRooms.map((column) => <option key={column.key} value={column.key}>{column.name} · {column.capacity ?? 'вместимость неизвестна'}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Мин. мест
              <select disabled={isLoading || !data} className="h-10 w-[84px] rounded-md border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900" value={minimumCapacity} onChange={(event) => handleMinimumCapacityChange(Number(event.target.value))}>
                <option value={0}>Нет</option>
                <option value={30}>От 30</option>
                <option value={50}>От 50</option>
                <option value={100}>От 100</option>
                <option value={200}>От 200</option>
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Макс. мест
              <select disabled={isLoading || !data} className="h-10 w-[84px] rounded-md border border-slate-300 bg-white px-2 text-sm font-normal text-slate-900" value={maximumCapacity} onChange={(event) => handleMaximumCapacityChange(Number(event.target.value))}>
                <option value={0}>Нет</option>
                <option value={30}>До 30</option>
                <option value={50}>До 50</option>
                <option value={100}>До 100</option>
                <option value={200}>До 200</option>
              </select>
            </label>
            <div className="flex min-w-0 items-end justify-end gap-2">
              <button type="button" disabled={isLoading || !data || !poolIsEditable} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50" onClick={() => setFreeRoomSearchOpen(true)} title={poolIsEditable ? undefined : 'Исторический пул доступен только для просмотра'}><Search size={16} />Поиск</button>
              <button type="button" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50" onClick={() => void toggleFullscreen()} title={isFullscreen ? 'Свернуть' : 'На весь экран'} aria-label={isFullscreen ? 'Свернуть' : 'На весь экран'}>{isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span className="hidden 2xl:inline">{isFullscreen ? 'Свернуть' : 'На весь экран'}</span></button>
              <button type="button" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50" onClick={() => setMessage('Экспорт будет добавлен отдельным этапом.')}><Download size={16} />Экспорт</button>
              <button type="button" disabled={isLoading} style={{ backgroundColor: isLoading ? 'var(--app-primary-disabled, #7fb0d4)' : 'var(--app-primary, #3b7fb3)', borderColor: isLoading ? 'var(--app-primary-disabled, #7fb0d4)' : 'var(--app-primary, #3b7fb3)', color: '#ffffff' }} className="app-button-primary inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-[var(--app-primary,#3b7fb3)] bg-[var(--app-primary,#3b7fb3)] px-4 text-sm font-semibold text-white shadow-sm hover:border-[var(--app-primary-hover,#326f9d)] hover:bg-[var(--app-primary-hover,#326f9d)] active:border-[var(--app-primary-active,#2c628a)] active:bg-[var(--app-primary-active,#2c628a)] disabled:border-[var(--app-primary-disabled,#7fb0d4)] disabled:bg-[var(--app-primary-disabled,#7fb0d4)] disabled:opacity-70" onClick={() => void refresh(selectedPoolId || null)}><RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />Обновить</button>
            </div>
          </div>
          {activePool ? <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">{activePool.name}</span>
            <span>Учебный год: {activePool.academicYear}/{activePool.academicYear + 1}</span>
            <span>Семестр: {activePool.period}</span>
            <span>Период: {activePool.dateFrom ?? '—'} — {activePool.dateTo ?? '—'}</span>
            {!poolIsEditable ? <span className="font-semibold text-amber-700">Только просмотр</span> : null}
          </div> : null}
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
          <div
            ref={gridScrollRef}
            className={`min-h-0 flex-1 overflow-auto ${isGridDragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
            onPointerDown={handleGridPointerDown}
            onPointerMove={handleGridPointerMove}
            onPointerUp={finishGridDrag}
            onPointerCancel={finishGridDrag}
            onPointerLeave={cancelPendingGridDrag}
            onClickCapture={suppressClickAfterGridDrag}
            onDoubleClickCapture={(event) => {
              suppressClickAfterGridDrag(event)
              if (!poolIsEditable) {
                event.preventDefault()
                event.stopPropagation()
                setMessage('Исторический пул доступен только для просмотра.')
              }
            }}
          >
            {isLoading ? <div className="flex min-h-full items-center justify-center text-sm text-slate-500">Загрузка расписания аудиторий…</div> : null}
            {!isLoading && data ? (
              <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-40 h-[72px] w-[56px] min-w-[56px] border-b border-r border-slate-300 bg-[#eef5fb] px-2 text-center text-xs font-bold uppercase tracking-wide text-slate-600">День</th>
                    <th className="sticky left-[56px] top-0 z-40 h-[72px] w-[100px] min-w-[100px] border-b border-r border-slate-300 bg-[#eef5fb] px-2 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Время</th>
                    {visibleRooms.map((column) => (
                      <th key={column.key} className="sticky top-0 z-30 h-[72px] w-[230px] min-w-[230px] border-b border-r border-slate-300 bg-[#f8fbfe] px-3 py-2 text-left align-middle">
                        <div className="flex items-start gap-2">
                          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelectedRoom(column.key)} title="Показать только эту аудиторию">
                            <span className="block truncate font-bold text-[#123b67]">Ауд. {column.name}</span>
                            <span className="mt-0.5 block truncate text-xs font-normal text-slate-500">{column.buildingId == null ? 'Здание не определено' : buildingLabel(buildingsById.get(column.buildingId), String(column.buildingId))}</span>
                            <span className={`block text-xs font-semibold ${column.capacity == null ? 'text-amber-700' : 'text-blue-700'}`}>{column.capacity == null ? 'вместимость неизвестна' : `${column.capacity} мест`}</span>
                          </button>
                          {column.roomId == null && column.sourceRoomText ? <button type="button" className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100" onClick={(event) => { event.stopPropagation(); setBindingTarget(column) }} title={`Связать «${column.sourceRoomText}» с аудиторным фондом`} aria-label={`Связать аудиторию ${column.sourceRoomText}`}><Link2 size={15} /></button> : null}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.map((dayOfWeek) => (
                    <tr key={dayOfWeek}>
                      <th className="sticky left-0 z-20 w-[56px] min-w-[56px] border-b border-r border-slate-300 bg-[#f6f9fc] px-1 py-3 text-center align-middle font-bold text-[#123b67]">
                        <span className="mx-auto block whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{DAY_NAMES[dayOfWeek - 1]} · {occupancyDayLabel(selectedWeekStart, dayOfWeek)}</span>
                      </th>
                      <th className="sticky left-[56px] z-20 w-[100px] min-w-[100px] border-b border-r border-slate-300 bg-white p-0 text-left align-top">
                        <div className="relative" style={{ height: dayHeight }}>
                          {bellSlots.map((slot) => {
                            const geometry = scheduleBoardTimeGeometry(slot, timeline)
                            return geometry ? <div key={slot.paraNumId} className="absolute left-0 right-0 border-y border-dashed border-blue-300 px-2" style={{ top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%` }}>
                              <span className="absolute left-2 top-1 block text-[10px] font-normal tabular-nums text-slate-500">{slot.startTime}</span>
                              <span className="flex h-full items-center justify-center text-xs font-bold text-[#123b67]">{slot.pairNo} пара</span>
                              <span className="absolute bottom-1 left-2 block text-[10px] font-normal tabular-nums text-slate-500">{slot.endTime}</span>
                            </div> : null
                          })}
                        </div>
                      </th>
                      {visibleRooms.map((column) => {
                        const lessons = lessonsByDayRoom.get(dayRoomKey(dayOfWeek, column.key)) ?? []
                        const blocks = groupLessonsForParityDisplay(lessons)
                        const lanes = buildScheduleBoardLaneLayout(blocks.map((block) => ({ scheduleId: block.layoutId, startTime: block.startTime, endTime: block.endTime })))
                        return <td key={column.key} className="w-[230px] min-w-[230px] border-b border-r border-slate-200 bg-white p-0 align-top">
                          <div className="relative" style={{ height: dayHeight }}>
                            {bellSlots.map((slot) => {
                              const geometry = scheduleBoardTimeGeometry(slot, timeline)
                              return geometry ? <button key={slot.paraNumId} type="button" className="absolute left-0 right-0 z-0 border-y border-dashed border-blue-200 bg-blue-50/20 text-transparent hover:bg-blue-50/60 focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500" style={{ top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%` }} title={`Двойной щелчок. Создать занятие: ${DAY_NAMES[dayOfWeek - 1]}, ауд. ${column.name}, ${slot.startTime}–${slot.endTime}`} aria-label={`Создать занятие двойным щелчком: ${DAY_NAMES[dayOfWeek - 1]}, аудитория ${column.name}, ${slot.startTime}–${slot.endTime}`} onDoubleClick={() => setEditorTarget({ lesson: null, room: column, dayOfWeek, startTime: slot.startTime, endTime: slot.endTime, pairNo: slot.pairNo })}>Создать занятие</button> : null
                            })}
                            {blocks.map((block) => {
                              const geometry = scheduleBoardTimeGeometry(block, timeline)
                              if (!geometry) return null
                              const lane = lanes.get(block.layoutId) ?? { lane: 0, laneCount: 1 }
                              const width = 100 / lane.laneCount
                              const regularLesson = block.lessons.length === 1 && block.lessons[0].weekParity !== 1 && block.lessons[0].weekParity !== 2 ? block.lessons[0] : null
                              const position = { top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%`, left: `calc(${lane.lane * width}% + 3px)`, width: `calc(${width}% - 6px)` }
                              const regularLoad = regularLesson ? loadsById.get(regularLesson.loadId) : undefined
                              const regularFaculty = regularLesson ? regularLoad?.facultyName || `Факультет #${regularLesson.facultyId}` : ''
                              const regularAisBadge = aisLoadBadge(regularLoad?.loadKind)
                              const conflictClassName = lane.laneCount > 1 ? 'ring-2 ring-red-500' : ''
                              if (regularLesson) return <button key={block.key} type="button" aria-pressed={selectedLessonId === regularLesson.id} className={`absolute overflow-hidden rounded-md border px-2 py-1.5 text-left shadow-sm ${selectedLessonId === regularLesson.id ? 'z-30 outline outline-2 outline-offset-[-3px] outline-[#123b67]' : 'z-10'} ${roomOccupancyLessonTone(regularLesson.classTypeText)} ${conflictClassName}`} style={position} onClick={() => setSelectedLessonId(regularLesson.id)} onDoubleClick={() => { if (!regularAisBadge) setEditorTarget({ lesson: regularLesson, room: column, dayOfWeek: regularLesson.dayOfWeek, startTime: regularLesson.startTime, endTime: regularLesson.endTime, pairNo: regularLesson.pairNo }) }} title={`${regularAisBadge ? 'Занятие передано из АИС и изменяется в редакторе серии' : 'Один щелчок — выбрать, двойной — открыть редактор'}\n${regularFaculty}\n${regularLesson.subjectText}\n${lessonCourseType(regularLesson)}\n${regularLesson.teacherText}\n${regularLesson.startTime}–${regularLesson.endTime}`}>
                                {regularAisBadge ? <span className="absolute right-1 top-1 rounded bg-[#163a5f] px-1 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">{regularAisBadge}</span> : null}
                                <span className="line-clamp-2 block text-sm font-extrabold leading-4">{regularFaculty}</span>
                                <span className="line-clamp-2 block text-xs font-semibold leading-4">{regularLesson.subjectText}</span>
                                <span className="block truncate text-[10px]">{lessonCourseType(regularLesson)}</span>
                                <span className="block truncate text-[10px] opacity-70">{regularLesson.teacherText || 'Преподаватель не указан'}</span>
                                <span className="block truncate text-[9px] font-medium tabular-nums opacity-65">{regularLesson.startTime}–{regularLesson.endTime}</span>
                              </button>

                              const upperLesson = block.lessons.find((lesson) => lesson.weekParity === 1)
                              const lowerLesson = block.lessons.find((lesson) => lesson.weekParity === 2)
                              const upperFaculty = upperLesson ? loadsById.get(upperLesson.loadId)?.facultyName || `Факультет #${upperLesson.facultyId}` : ''
                              const lowerFaculty = lowerLesson ? loadsById.get(lowerLesson.loadId)?.facultyName || `Факультет #${lowerLesson.facultyId}` : ''
                              return <div key={block.key} className={`absolute z-10 overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm ${conflictClassName}`} style={position}>
                                {upperLesson ? <button type="button" aria-pressed={selectedLessonId === upperLesson.id} className={`absolute inset-0 overflow-hidden text-left ${selectedLessonId === upperLesson.id ? 'z-10 outline outline-2 outline-offset-[-3px] outline-[#123b67]' : ''} ${roomOccupancyLessonTone(upperLesson.classTypeText)}`} style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} onClick={() => setSelectedLessonId(upperLesson.id)} onDoubleClick={() => setEditorTarget({ lesson: upperLesson, room: column, dayOfWeek: upperLesson.dayOfWeek, startTime: upperLesson.startTime, endTime: upperLesson.endTime, pairNo: upperLesson.pairNo })} title={`Один щелчок — выбрать, двойной — открыть редактор верхней недели\n${upperFaculty}\n${upperLesson.subjectText}\n${lessonCourseType(upperLesson)}\n${upperLesson.startTime}–${upperLesson.endTime}`}>
                                  <span className="absolute left-2 top-1.5 block w-[68%]">
                                    <span className="block truncate text-[11px] font-extrabold leading-3.5">{upperFaculty}</span>
                                    <span className="line-clamp-2 block text-[10px] font-semibold leading-3">{upperLesson.subjectText}</span>
                                    <span className="block truncate text-[9px]">{lessonCourseType(upperLesson)}</span>
                                  </span>
                                </button> : null}
                                {lowerLesson ? <button type="button" aria-pressed={selectedLessonId === lowerLesson.id} className={`absolute inset-0 overflow-hidden text-right ${selectedLessonId === lowerLesson.id ? 'z-10 outline outline-2 outline-offset-[-3px] outline-[#123b67]' : ''} ${roomOccupancyLessonTone(lowerLesson.classTypeText)}`} style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }} onClick={() => setSelectedLessonId(lowerLesson.id)} onDoubleClick={() => setEditorTarget({ lesson: lowerLesson, room: column, dayOfWeek: lowerLesson.dayOfWeek, startTime: lowerLesson.startTime, endTime: lowerLesson.endTime, pairNo: lowerLesson.pairNo })} title={`Один щелчок — выбрать, двойной — открыть редактор нижней недели\n${lowerFaculty}\n${lowerLesson.subjectText}\n${lessonCourseType(lowerLesson)}\n${lowerLesson.startTime}–${lowerLesson.endTime}`}>
                                  <span className="absolute bottom-1.5 right-2 block w-[68%]">
                                    <span className="block truncate text-[11px] font-extrabold leading-3.5">{lowerFaculty}</span>
                                    <span className="line-clamp-2 block text-[10px] font-semibold leading-3">{lowerLesson.subjectText}</span>
                                    <span className="block truncate text-[9px]">{lessonCourseType(lowerLesson)}</span>
                                  </span>
                                </button> : null}
                                <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-20" style={{ background: 'linear-gradient(to bottom right, transparent calc(50% - 0.75px), rgb(100 116 139) 50%, transparent calc(50% + 0.75px))' }} />
                              </div>
                            })}
                          </div>
                        </td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
          {!isLoading && data && !visibleRooms.length ? <div className="border-t border-slate-200 px-4 py-8 text-center text-sm text-slate-500">Для выбранных фильтров аудитории не найдены.</div> : null}
          <div className="flex flex-wrap items-center gap-4 border-t border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">
            <span className="flex flex-wrap items-center gap-2" aria-label="Цвета типов занятий">
              {ROOM_OCCUPANCY_LESSON_TONE_LEGEND.map((tone) => <span key={tone.key} className="inline-flex items-center gap-1"><span aria-hidden="true" className={`h-3 w-3 rounded-sm border ${tone.className}`} />{tone.label}</span>)}
              <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="h-3 w-3 rounded-sm border border-slate-200 bg-white ring-2 ring-red-500" />Пересечение</span>
            </span>
            <span>Колесо или перетаскивание мышью — прокрутка таблицы</span><span>Горизонтально — аудитории</span><span>Вертикально — дни недели</span><span className="ml-auto">Слева направо: вместимость по убыванию, неизвестная — в конце</span>
          </div>
        </div>
      </section>

      {dialogPortalTarget && editorTarget && activePool && poolIsEditable && data ? createPortal(
        <LessonEditorDialog target={editorTarget} loadPoolId={activePool.id} poolDateFrom={activePool.dateFrom} poolDateTo={activePool.dateTo} loads={data.loads} rooms={editorRooms} bellSlots={bellSlots} onClose={() => setEditorTarget(null)} onSaved={handleSaved} onError={showError} />,
        dialogPortalTarget
      ) : null}

      {dialogPortalTarget && bindingTarget?.sourceRoomText && activePool && poolIsEditable && data ? createPortal(
        <RoomBindingDialog loadPoolId={activePool.id} sourceRoomText={bindingTarget.sourceRoomText} affectedCount={bindingTarget.unresolvedLessonCount} buildings={data.buildings} rooms={data.rooms} onClose={() => setBindingTarget(null)} onRoomCreated={handleRoomCreated} onSaved={handleBindingSaved} onError={showError} />,
        dialogPortalTarget
      ) : null}

      {dialogPortalTarget && freeRoomSearchOpen && poolIsEditable && data ? createPortal(
        <FreeRoomSearchDialog
          buildings={data.buildings}
          rooms={data.rooms}
          lessons={data.lessons}
          bellSlots={bellSlots}
          initialCampusName={selectedCampus === 'all' ? '' : campusLabel(selectedCampus)}
          initialBuildingId={selectedBuilding === 'all' || selectedBuilding === 'unknown' ? null : Number(selectedBuilding)}
          poolDateFrom={data.selectedPool?.dateFrom ?? null}
          poolDateTo={data.selectedPool?.dateTo ?? null}
          onClose={() => setFreeRoomSearchOpen(false)}
          onChoose={handleFreeRoomChoose}
        />,
        dialogPortalTarget
      ) : null}

      <OperationMessageCloud isVisible={Boolean(message)} message={message} onClose={() => setMessage('')} />
      <HelpDocumentDialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Справка: загруженность аудиторий" summary="Пулы загрузки, схемы звонков и недельная шахматка аудиторий" slug="room-occupancy-report" frameTitle="Справка по загруженности аудиторий" />
    </AppShell>
  )
}
