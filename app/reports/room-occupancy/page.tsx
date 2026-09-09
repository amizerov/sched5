'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Download, Maximize2, Minimize2, RefreshCw } from 'lucide-react'

import AppShell from '@/components/AppShell'
import { OperationMessageCloud } from '@/components/InfoCloud'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'
import { groupLessonsForParityDisplay, sortRoomColumnsByCapacity } from '@/lib/room-occupancy-grid'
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
  type RoomOccupancyPool
} from './actions'
import LessonEditorDialog, { type LessonEditorTarget } from './LessonEditorDialog'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
const LESSON_TONES = [
  'border-blue-200 bg-blue-50 text-blue-950',
  'border-emerald-200 bg-emerald-50 text-emerald-950',
  'border-amber-200 bg-amber-50 text-amber-950',
  'border-violet-200 bg-violet-50 text-violet-950',
  'border-rose-200 bg-rose-50 text-rose-950'
]

type RoomColumn = {
  key: string
  roomId: number | null
  name: string
  capacity: number | null
  buildingId: number | null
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
      buildingId: lesson.buildingId ?? current?.buildingId ?? null
    })
  }
  return sortRoomColumnsByCapacity([...columns.values()])
}

function lessonTone(lesson: RoomOccupancyLesson): string {
  const seed = lesson.classTypeId ?? Array.from(lesson.classTypeText || lesson.subjectText).reduce((sum, character) => sum + character.charCodeAt(0), 0)
  return LESSON_TONES[Math.abs(seed) % LESSON_TONES.length]
}

function lessonCourseType(lesson: RoomOccupancyLesson): string {
  return `${lesson.course == null ? 'Курс не указан' : `${lesson.course} курс`} · ${lesson.classTypeText || 'Тип не указан'}`
}

function periodName(period: number): string {
  if (period === 1) return 'Осень'
  if (period === 2) return 'Весна'
  return `Период ${period}`
}

function poolLabel(pool: RoomOccupancyPool): string {
  const year = Number.isFinite(pool.academicYear) ? `${pool.academicYear}/${pool.academicYear + 1}` : 'год не указан'
  return `${pool.name} · ${periodName(pool.period)} ${year}`
}

export default function RoomOccupancyPage() {
  const reportRef = useRef<HTMLElement>(null)
  const [data, setData] = useState<Extract<RoomOccupancyDataResult, { success: true }> | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [bellSchemaId, setBellSchemaId] = useState(0)
  const [selectedBuilding, setSelectedBuilding] = useState('all')
  const [selectedRoom, setSelectedRoom] = useState('all')
  const [minimumCapacity, setMinimumCapacity] = useState(100)
  const [editorTarget, setEditorTarget] = useState<LessonEditorTarget | null>(null)
  const [message, setMessage] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const refresh = useCallback(async (loadPoolId?: number | null) => {
    setIsLoading(true)
    const result = await loadRoomOccupancyData(loadPoolId)
    if (!result.success) {
      setData(null)
      setMessage(result.message)
    } else {
      setData(result)
      setBellSchemaId((current) => result.bellSchemas.some((schema) => schema.id === current) ? current : result.bellSchemas[0]?.id ?? 0)
    }
    setIsLoading(false)
  }, [])

  useEffect(() => { void refresh(null) }, [refresh])

  useEffect(() => {
    const openHelp = () => setHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  useEffect(() => {
    const updateFullscreenState = () => setIsFullscreen(document.fullscreenElement === reportRef.current)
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
  const poolLessons = useMemo(() => data?.lessons ?? [], [data?.lessons])
  const buildingsById = useMemo(() => new Map((data?.buildings ?? []).map((building) => [building.id, building])), [data?.buildings])

  const buildings = useMemo(() => {
    const values = new Set(poolLessons.map((lesson) => buildingKey(lesson.buildingId)))
    return [...values].sort((left, right) => {
      if (left === 'unknown') return 1
      if (right === 'unknown') return -1
      return buildingLabel(buildingsById.get(Number(left)), left).localeCompare(buildingLabel(buildingsById.get(Number(right)), right), 'ru', { numeric: true })
    })
  }, [buildingsById, poolLessons])

  const buildingLessons = useMemo(() => poolLessons.filter((lesson) => (
    selectedBuilding === 'all' || buildingKey(lesson.buildingId) === selectedBuilding
  )), [poolLessons, selectedBuilding])

  const availableRooms = useMemo(() => roomColumns(buildingLessons).filter((column) => (
    column.capacity == null || column.capacity >= minimumCapacity
  )), [buildingLessons, minimumCapacity])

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
    const result = new Map<string, RoomColumn & { label?: string; campusName?: string; buildingName?: string }>()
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
  const showError = useCallback((nextMessage: string) => setMessage(nextMessage), [])
  const handleSaved = useCallback((result: Extract<RoomOccupancyLessonActionResult, { success: true }>) => {
    setEditorTarget(null)
    setMessage(result.message)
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

  return (
    <AppShell width="full" showFooter={false} pageClassName="room-occupancy-page" mainClassName="flex min-h-0 flex-col overflow-hidden px-3 pb-4 pt-4">
      <section ref={reportRef} className="room-occupancy-report mx-auto flex min-h-0 w-full max-w-[1900px] flex-1 flex-col gap-3">
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-3 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[max-content_max-content_max-content_max-content_max-content_minmax(136px,1fr)]">
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Пул загрузки
              <select disabled={isLoading || !data} className="h-10 min-w-[170px] max-w-[210px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={activePool?.id ?? ''} onChange={(event) => { setSelectedBuilding('all'); setSelectedRoom('all'); void refresh(Number(event.target.value)) }}>
                {(data?.pools ?? []).map((pool) => <option key={pool.id} value={pool.id}>{poolLabel(pool)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Схема звонков
              <select disabled={isLoading || !data} className="h-10 min-w-[120px] max-w-[170px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={bellSchemaId} onChange={(event) => setBellSchemaId(Number(event.target.value))}>
                {(data?.bellSchemas ?? []).map((schema) => <option key={schema.id} value={schema.id}>{schema.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Здание
              <select disabled={isLoading || !data} className="h-10 min-w-[120px] max-w-[210px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedBuilding} onChange={(event) => { setSelectedBuilding(event.target.value); setSelectedRoom('all') }}>
                <option value="all">Все здания</option>
                {buildings.map((key) => <option key={key} value={key}>{buildingLabel(buildingsById.get(Number(key)), key)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Аудитория
              <select disabled={isLoading || !data} className="h-10 min-w-[125px] max-w-[170px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)}>
                <option value="all">Все аудитории</option>
                {availableRooms.map((column) => <option key={column.key} value={column.key}>{column.name} · {column.capacity ?? 'вместимость неизвестна'}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-600">Мин. вместимость
              <select disabled={isLoading || !data} className="h-10 min-w-[145px] max-w-[170px] [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900" value={minimumCapacity} onChange={(event) => setMinimumCapacity(Number(event.target.value))}>
                <option value={0}>Без ограничения</option>
                <option value={30}>От 30 мест</option>
                <option value={50}>От 50 мест</option>
                <option value={100}>От 100 мест</option>
                <option value={200}>От 200 мест</option>
              </select>
            </label>
            <div className="flex min-w-0 items-end justify-end gap-2">
              <button type="button" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50" onClick={() => void toggleFullscreen()} title={isFullscreen ? 'Свернуть' : 'На весь экран'} aria-label={isFullscreen ? 'Свернуть' : 'На весь экран'}>{isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}<span className="hidden 2xl:inline">{isFullscreen ? 'Свернуть' : 'На весь экран'}</span></button>
              <button type="button" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50" onClick={() => setMessage('Экспорт будет добавлен отдельным этапом.')}><Download size={16} />Экспорт</button>
              <button type="button" disabled={isLoading} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-md border border-blue-700 bg-blue-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 disabled:opacity-50" onClick={() => void refresh(activePool?.id)}><RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />Обновить</button>
            </div>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm">
          <div className="min-h-0 flex-1 overflow-auto">
            {isLoading ? <div className="flex min-h-full items-center justify-center text-sm text-slate-500">Загрузка расписания аудиторий…</div> : null}
            {!isLoading && data ? (
              <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-40 h-[72px] w-[56px] min-w-[56px] border-b border-r border-slate-300 bg-[#eef5fb] px-2 text-center text-xs font-bold uppercase tracking-wide text-slate-600">День</th>
                    <th className="sticky left-[56px] top-0 z-40 h-[72px] w-[100px] min-w-[100px] border-b border-r border-slate-300 bg-[#eef5fb] px-2 text-left text-xs font-bold uppercase tracking-wide text-slate-600">Время</th>
                    {visibleRooms.map((column) => (
                      <th key={column.key} className="sticky top-0 z-30 h-[72px] w-[230px] min-w-[230px] border-b border-r border-slate-300 bg-[#f8fbfe] px-3 py-2 text-left align-middle">
                        <button type="button" className="block w-full text-left" onClick={() => setSelectedRoom(column.key)} title="Показать только эту аудиторию">
                          <span className="block truncate font-bold text-[#123b67]">Ауд. {column.name}</span>
                          <span className="mt-0.5 block truncate text-xs font-normal text-slate-500">{column.buildingId == null ? 'Здание не определено' : buildingLabel(buildingsById.get(column.buildingId), String(column.buildingId))}</span>
                          <span className={`block text-xs font-semibold ${column.capacity == null ? 'text-amber-700' : 'text-blue-700'}`}>{column.capacity == null ? 'вместимость неизвестна' : `${column.capacity} мест`}</span>
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.map((dayOfWeek) => (
                    <tr key={dayOfWeek}>
                      <th className="sticky left-0 z-20 w-[56px] min-w-[56px] border-b border-r border-slate-300 bg-[#f6f9fc] px-1 py-3 text-center align-middle font-bold text-[#123b67]">
                        <span className="mx-auto block whitespace-nowrap [writing-mode:vertical-rl] rotate-180">{DAY_NAMES[dayOfWeek - 1]}</span>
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
                              return geometry ? <button key={slot.paraNumId} type="button" className="absolute left-0 right-0 z-0 border-y border-dashed border-blue-200 bg-blue-50/20 text-transparent hover:bg-blue-50/60 focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500" style={{ top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%` }} title={`Создать занятие: ${DAY_NAMES[dayOfWeek - 1]}, ауд. ${column.name}, ${slot.startTime}–${slot.endTime}`} aria-label={`Создать занятие: ${DAY_NAMES[dayOfWeek - 1]}, аудитория ${column.name}, ${slot.startTime}–${slot.endTime}`} onClick={() => setEditorTarget({ lesson: null, room: column, dayOfWeek, startTime: slot.startTime, endTime: slot.endTime, pairNo: slot.pairNo })}>Создать занятие</button> : null
                            })}
                            {blocks.map((block) => {
                              const geometry = scheduleBoardTimeGeometry(block, timeline)
                              if (!geometry) return null
                              const lane = lanes.get(block.layoutId) ?? { lane: 0, laneCount: 1 }
                              const width = 100 / lane.laneCount
                              const regularLesson = block.lessons.length === 1 && block.lessons[0].weekParity !== 1 && block.lessons[0].weekParity !== 2 ? block.lessons[0] : null
                              const position = { top: `${geometry.topPercent}%`, height: `${geometry.heightPercent}%`, left: `calc(${lane.lane * width}% + 3px)`, width: `calc(${width}% - 6px)` }
                              if (regularLesson) return <button key={block.key} type="button" className={`absolute z-10 overflow-hidden rounded-md border px-2 py-1.5 text-left shadow-sm ${lessonTone(regularLesson)}`} style={position} onClick={() => setEditorTarget({ lesson: regularLesson, room: column, dayOfWeek: regularLesson.dayOfWeek, startTime: regularLesson.startTime, endTime: regularLesson.endTime, pairNo: regularLesson.pairNo })} title={`${regularLesson.startTime}–${regularLesson.endTime}\n${regularLesson.subjectText}\n${regularLesson.teacherText}\n${regularLesson.groupsText}`}>
                                <span className="block truncate text-[10px] font-semibold tabular-nums opacity-75">{regularLesson.startTime}–{regularLesson.endTime}</span>
                                <span className="line-clamp-2 block text-xs font-bold leading-4">{regularLesson.subjectText}</span>
                                <span className="block truncate text-[11px]">{lessonCourseType(regularLesson)}</span>
                                <span className="block truncate text-[11px] opacity-80">{regularLesson.groupsText || 'Группы не указаны'}</span>
                                <span className="block truncate text-[11px] opacity-70">{regularLesson.teacherText || 'Преподаватель не указан'}</span>
                              </button>

                              const upperLesson = block.lessons.find((lesson) => lesson.weekParity === 1)
                              const lowerLesson = block.lessons.find((lesson) => lesson.weekParity === 2)
                              return <div key={block.key} className="absolute z-10 overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm" style={position}>
                                {upperLesson ? <button type="button" className={`absolute inset-0 overflow-hidden text-left ${lessonTone(upperLesson)}`} style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }} onClick={() => setEditorTarget({ lesson: upperLesson, room: column, dayOfWeek: upperLesson.dayOfWeek, startTime: upperLesson.startTime, endTime: upperLesson.endTime, pairNo: upperLesson.pairNo })} title={`Верхняя неделя\n${upperLesson.startTime}–${upperLesson.endTime}\n${upperLesson.subjectText}`}>
                                  <span className="absolute left-2 top-1.5 block w-[68%]">
                                    <span className="line-clamp-2 block text-[11px] font-bold leading-3.5">{upperLesson.subjectText}</span>
                                    <span className="block truncate text-[9px]">{lessonCourseType(upperLesson)}</span>
                                  </span>
                                </button> : null}
                                {lowerLesson ? <button type="button" className={`absolute inset-0 overflow-hidden text-right ${lessonTone(lowerLesson)}`} style={{ clipPath: 'polygon(100% 0, 100% 100%, 0 100%)' }} onClick={() => setEditorTarget({ lesson: lowerLesson, room: column, dayOfWeek: lowerLesson.dayOfWeek, startTime: lowerLesson.startTime, endTime: lowerLesson.endTime, pairNo: lowerLesson.pairNo })} title={`Нижняя неделя\n${lowerLesson.startTime}–${lowerLesson.endTime}\n${lowerLesson.subjectText}`}>
                                  <span className="absolute bottom-1.5 right-2 block w-[68%]">
                                    <span className="line-clamp-2 block text-[11px] font-bold leading-3.5">{lowerLesson.subjectText}</span>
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
            <span>Горизонтальная прокрутка — аудитории</span><span>Вертикальная прокрутка — дни недели</span><span className="ml-auto">Слева направо: вместимость по убыванию, неизвестная — в конце</span>
          </div>
        </div>
      </section>

      {editorTarget && activePool && data ? <LessonEditorDialog target={editorTarget} loadPoolId={activePool.id} loads={data.loads} rooms={editorRooms} bellSlots={bellSlots} onClose={() => setEditorTarget(null)} onSaved={handleSaved} onError={showError} /> : null}

      <OperationMessageCloud isVisible={Boolean(message)} message={message} onClose={() => setMessage('')} />
      <HelpDocumentDialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Справка: загруженность аудиторий" summary="Пулы загрузки, схемы звонков и недельная шахматка аудиторий" slug="room-occupancy-report" frameTitle="Справка по загруженности аудиторий" />
    </AppShell>
  )
}
