'use client'

import { useEffect, useRef, useMemo, useState } from 'react'
import { Plus, Trash2, X } from 'lucide-react'
import Alert from '@/components/Alert'
import { roomOccupancyAcademicDate, roomOccupancyAcademicWeek, roomOccupancyDateDayOfWeek } from '@/lib/room-occupancy-free-room-search'

import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import {
  deleteRoomOccupancyLesson,
  loadRoomOccupancyLessonGroups,
  saveRoomOccupancyLesson,
  type RoomOccupancyBellSlot,
  type RoomOccupancyLesson,
  type RoomOccupancyLessonActionResult,
  type RoomOccupancyLessonGroup,
  type RoomOccupancyLoad
} from './actions'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']

export type LessonEditorRoom = {
  key: string
  roomId: number | null
  name: string
  label?: string
  capacity: number | null
  buildingId: number | null
  campusName?: string
  buildingName?: string
}

export type LessonEditorTarget = {
  lesson: RoomOccupancyLesson | null
  room: LessonEditorRoom
  dayOfWeek: number
  startTime: string
  endTime: string
  pairNo: number | null
  weekParity?: number
  startWeek?: number | null
  endWeek?: number | null
  exactDate?: string | null
}

type Props = {
  target: LessonEditorTarget
  loadPoolId: number
  poolDateFrom: string | null
  poolDateTo: string | null
  loads: RoomOccupancyLoad[]
  rooms: LessonEditorRoom[]
  bellSlots: RoomOccupancyBellSlot[]
  onClose: () => void
  onSaved: (result: Extract<RoomOccupancyLessonActionResult, { success: true }>) => void
  onError: (message: string) => void
}

type GroupDraft = { key: string; id: number | null; groupId: number | null; name: string; studentsCount: string }
type OccurrenceMode = 'regular' | 'single'

function groupDraft(group?: Partial<RoomOccupancyLessonGroup>): GroupDraft {
  return {
    key: `${Date.now()}-${Math.random()}`,
    id: group?.id ?? null,
    groupId: group?.groupId ?? null,
    name: group?.name ?? '',
    studentsCount: group?.studentsCount == null ? '' : String(group.studentsCount)
  }
}

function fallbackGroups(groupsText: string): GroupDraft[] {
  return groupsText.split(',').map((name) => name.trim()).filter(Boolean).map((name) => groupDraft({ name }))
}

function loadCourseKey(load: Pick<RoomOccupancyLoad, 'course'>): string {
  return load.course == null ? 'none' : String(load.course)
}

function loadKindKey(load: Pick<RoomOccupancyLoad, 'loadKind'>): string {
  return load.loadKind.trim() || 'none'
}

function roomCampus(room: LessonEditorRoom): string {
  return room.campusName?.trim() || 'Не определён'
}

function roomBuildingKey(room: LessonEditorRoom): string {
  if (room.buildingId != null) return `id:${room.buildingId}`
  return `name:${room.buildingName?.trim() || 'Не определён'}`
}

type AddGroupDialogProps = {
  onClose: () => void
  onAdd: (name: string) => boolean
}

type ConfirmationState = {
  kind: 'delete' | 'conflict'
  message: string
}

function AddGroupDialog({ onClose, onAdd }: AddGroupDialogProps) {
  const initialWindowState = useMemo(() => ({ x: 520, y: 220, width: 400, height: 220 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 360,
    minHeight: 200,
    storageKey: 'roomOccupancyAddGroupDialog'
  })
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const submit = () => {
    const value = name.trim()
    if (!value) {
      setError('Укажите название группы.')
      return
    }
    if (!onAdd(value)) {
      setError('Такая группа уже добавлена.')
      return
    }
    onClose()
  }

  const inputClass = 'h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100'

  return <div className="fixed inset-0 z-[70]" role="presentation">
    <div className="absolute inset-0 bg-slate-950/20" onMouseDown={onClose} />
    <div role="dialog" aria-modal="true" aria-labelledby="add-group-title" className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden`} ref={dialogRef} style={windowStyle}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => { event.preventDefault(); submit() }}>
        <header className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <h2 id="add-group-title" className="text-base font-bold text-slate-900">Добавление группы</h2>
          <button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-white/70" onClick={onClose} aria-label="Закрыть" data-no-window-drag><X size={18} /></button>
        </header>
        <div className="min-h-0 flex-1 p-4">
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Название группы
            <input autoFocus className={inputClass} maxLength={150} value={name} onChange={(event) => { setName(event.target.value); setError('') }} />
          </label>
          {error ? <p className="mt-2 text-xs font-medium text-red-700">{error}</p> : null}
        </div>
        <footer className={`${oneCFooterClassName} flex shrink-0 justify-end gap-2 px-4 py-3`}>
          <button type="button" className="h-9 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50" onClick={onClose}>Отмена</button>
          <button type="submit" className="h-9 rounded-md border border-amber-500 bg-amber-400 px-4 text-sm font-semibold text-slate-950 hover:bg-amber-300">Добавить</button>
        </footer>
      </form>
      <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
    </div>
  </div>
}

export default function LessonEditorDialog({ target, loadPoolId, poolDateFrom, poolDateTo, loads, rooms, bellSlots, onClose, onSaved, onError }: Props) {
  const initialWindowState = useMemo(() => ({ x: 320, y: 80, width: 760, height: 680 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 640,
    minHeight: 520,
    storageKey: 'roomOccupancyLessonEditorDialog'
  })
  const lesson = target.lesson
  const [loadId, setLoadId] = useState(lesson?.loadId ?? loads[0]?.id ?? 0)
  const [roomKey, setRoomKey] = useState(target.room.key)
  const [dayOfWeek, setDayOfWeek] = useState(lesson?.dayOfWeek ?? target.dayOfWeek)
  const [startTime, setStartTime] = useState(lesson?.startTime ?? target.startTime)
  const [endTime, setEndTime] = useState(lesson?.endTime ?? target.endTime)
  const [subjectText, setSubjectText] = useState(lesson?.subjectText ?? '')
  const [classTypeText, setClassTypeText] = useState(lesson?.classTypeText ?? '')
  const [teacherText, setTeacherText] = useState(lesson?.teacherText ?? '')
  const [weekParity, setWeekParity] = useState(lesson?.weekParity ?? target.weekParity ?? 0)
  const initialStartWeek = lesson?.startWeek ?? target.startWeek ?? null
  const initialEndWeek = lesson?.endWeek ?? target.endWeek ?? null
  const inferredExactDate = target.exactDate ?? (initialStartWeek != null && initialStartWeek === initialEndWeek
    ? roomOccupancyAcademicDate(initialStartWeek, lesson?.dayOfWeek ?? target.dayOfWeek, poolDateFrom)
    : null)
  const [occurrenceMode, setOccurrenceMode] = useState<OccurrenceMode>(inferredExactDate ? 'single' : 'regular')
  const [exactDate, setExactDate] = useState(inferredExactDate ?? '')
  const [startWeek, setStartWeek] = useState(initialStartWeek == null ? '' : String(initialStartWeek))
  const [endWeek, setEndWeek] = useState(initialEndWeek == null ? '' : String(initialEndWeek))
  const [groups, setGroups] = useState<GroupDraft[]>(lesson ? fallbackGroups(lesson.groupsText) : [])
  const [isAddGroupOpen, setIsAddGroupOpen] = useState(false)
  const [isLoadingGroups, setIsLoadingGroups] = useState(Boolean(lesson))
  const [isSaving, setIsSaving] = useState(false)
  const [confirmation, setConfirmation] = useState<ConfirmationState | null>(null)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving && !isAddGroupOpen && !confirmation) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmation, isAddGroupOpen, isSaving, onClose])

  useEffect(() => {
    if (!lesson) return
    let active = true
    setIsLoadingGroups(true)
    void loadRoomOccupancyLessonGroups(lesson.id).then((result) => {
      if (!active) return
      if (result.success) setGroups(result.groups.map((group) => groupDraft(group)))
      else onError(result.message)
      setIsLoadingGroups(false)
    })
    return () => { active = false }
  }, [lesson, onError])

  const selectedRoom = useMemo(() => rooms.find((room) => room.key === roomKey) ?? target.room, [roomKey, rooms, target.room])
  const selectedLoad = useMemo(() => loads.find((load) => load.id === loadId) ?? loads[0] ?? null, [loadId, loads])
  const faculties = useMemo(() => {
    const result = new Map<number, string>()
    for (const load of loads) result.set(load.facultyId, load.facultyName)
    return [...result].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name, 'ru'))
  }, [loads])
  const courses = useMemo(() => {
    if (!selectedLoad) return []
    const result = new Map<string, number | null>()
    for (const load of loads) {
      if (load.facultyId === selectedLoad.facultyId) result.set(loadCourseKey(load), load.course)
    }
    return [...result].map(([key, course]) => ({ key, course })).sort((left, right) => (left.course ?? 0) - (right.course ?? 0))
  }, [loads, selectedLoad])
  const educationLevels = useMemo(() => {
    if (!selectedLoad) return []
    const result = new Map<string, string>()
    for (const load of loads) {
      if (load.facultyId !== selectedLoad.facultyId || loadCourseKey(load) !== loadCourseKey(selectedLoad)) continue
      result.set(loadKindKey(load), load.loadKind.trim() || 'Не указан')
    }
    return [...result].map(([key, name]) => ({ key, name })).sort((left, right) => left.name.localeCompare(right.name, 'ru'))
  }, [loads, selectedLoad])
  const selectedCampus = roomCampus(selectedRoom)
  const selectedBuilding = roomBuildingKey(selectedRoom)
  const campuses = useMemo(() => [...new Set(rooms.map(roomCampus))].sort((left, right) => left.localeCompare(right, 'ru')), [rooms])
  const buildings = useMemo(() => {
    const result = new Map<string, string>()
    for (const room of rooms) {
      if (roomCampus(room) !== selectedCampus) continue
      result.set(roomBuildingKey(room), room.buildingName?.trim() || 'Не определён')
    }
    return [...result].map(([key, name]) => ({ key, name })).sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true }))
  }, [rooms, selectedCampus])
  const availableEditorRooms = useMemo(() => rooms.filter((room) => roomCampus(room) === selectedCampus && roomBuildingKey(room) === selectedBuilding), [rooms, selectedBuilding, selectedCampus])
  const pairNo = useMemo(() => bellSlots.find((slot) => slot.startTime === startTime && slot.endTime === endTime)?.pairNo ?? null, [bellSlots, endTime, startTime])

  const selectExactDate = (date: string) => {
    setExactDate(date)
    const selectedDayOfWeek = roomOccupancyDateDayOfWeek(date)
    const selectedWeek = roomOccupancyAcademicWeek(date, poolDateFrom)
    if (selectedDayOfWeek != null) setDayOfWeek(selectedDayOfWeek)
    if (selectedWeek != null) {
      setWeekParity(0)
      setStartWeek(String(selectedWeek))
      setEndWeek(String(selectedWeek))
    }
  }

  const addGroup = (name: string): boolean => {
    const normalizedName = name.trim()
    if (!normalizedName || groups.some((group) => group.name.trim().toLocaleLowerCase('ru-RU') === normalizedName.toLocaleLowerCase('ru-RU'))) return false
    setGroups((current) => [...current, groupDraft({ name: normalizedName, studentsCount: null })])
    return true
  }

  const submit = async (confirmConflict = false) => {
    let effectiveDayOfWeek = dayOfWeek
    let effectiveWeekParity = weekParity
    let effectiveStartWeek = startWeek === '' ? null : Number(startWeek)
    let effectiveEndWeek = endWeek === '' ? null : Number(endWeek)
    if (occurrenceMode === 'single') {
      const selectedDayOfWeek = roomOccupancyDateDayOfWeek(exactDate)
      const selectedWeek = roomOccupancyAcademicWeek(exactDate, poolDateFrom)
      if (!exactDate || selectedDayOfWeek == null || selectedWeek == null || (poolDateFrom && exactDate < poolDateFrom) || (poolDateTo && exactDate > poolDateTo)) {
        onError('Выберите разовую дату внутри периода активного пула.')
        return
      }
      effectiveDayOfWeek = selectedDayOfWeek
      effectiveWeekParity = 0
      effectiveStartWeek = selectedWeek
      effectiveEndWeek = selectedWeek
    }
    setIsSaving(true)
    const result = await saveRoomOccupancyLesson({
      id: lesson?.id ?? null,
      loadPoolId,
      loadId,
      dayOfWeek: effectiveDayOfWeek,
      startTime,
      endTime,
      pairNo,
      roomId: selectedRoom.roomId,
      roomText: selectedRoom.name,
      roomCapacity: selectedRoom.capacity,
      buildingId: selectedRoom.buildingId,
      subjectText,
      classTypeText,
      teacherText,
      groups: groups.map((group) => ({
        id: group.id,
        groupId: group.groupId,
        name: group.name,
        studentsCount: group.studentsCount === '' ? null : Number(group.studentsCount)
      })),
      weekParity: effectiveWeekParity,
      startWeek: effectiveStartWeek,
      endWeek: effectiveEndWeek,
      confirmConflict
    })
    setIsSaving(false)
    if (result.success) return onSaved(result)
    if (result.conflict && !confirmConflict) {
      setConfirmation({ kind: 'conflict', message: result.message })
      return
    }
    setConfirmation(null)
    onError(result.message)
  }

  const remove = async () => {
    if (!lesson) return
    setIsSaving(true)
    const result = await deleteRoomOccupancyLesson(lesson.id, loadPoolId)
    setIsSaving(false)
    setConfirmation(null)
    if (result.success) onSaved(result)
    else onError(result.message)
  }

  const inputClass = 'h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100'
  const labelClass = 'grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600'

  return <div className="fixed inset-0 z-50" role="presentation">
    <div className="absolute inset-0 bg-slate-950/35" onMouseDown={() => { if (!isSaving) onClose() }} />
    <div role="dialog" aria-modal="true" aria-labelledby="lesson-editor-title" className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden`} ref={dialogRef} style={windowStyle}>
      <form className="flex min-h-0 flex-1 w-full flex-col" onSubmit={(event) => { event.preventDefault(); void submit() }}>
        <header className={`${oneCHeaderClassName} flex shrink-0 items-start justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <div>
            <h2 id="lesson-editor-title" className="text-lg font-bold text-slate-900">{lesson ? 'Редактор занятия' : 'Новое занятие'}</h2>
            <p className="mt-0.5 text-xs text-slate-500">Ауд. {selectedRoom.name} · {DAY_NAMES[dayOfWeek - 1]} · {startTime}–{endTime}</p>
          </div>
          <button type="button" disabled={isSaving} className="rounded-md p-1.5 text-slate-500 hover:bg-white/70" onClick={onClose} aria-label="Закрыть" data-no-window-drag><X size={20} /></button>
        </header>

        <div className="min-h-0 flex-1 space-y-5 overflow-auto p-5">
          <section className="rounded-md border border-slate-200 bg-slate-50 p-4">
            <div className="grid gap-3">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(120px,0.8fr)] gap-3">
                <label className={labelClass}>Кампус
                  <select className={inputClass} value={selectedCampus} onChange={(event) => { const nextRoom = rooms.find((room) => roomCampus(room) === event.target.value); if (nextRoom) setRoomKey(nextRoom.key) }}>{campuses.map((campus) => <option key={campus} value={campus}>{campus}</option>)}</select>
                </label>
                <label className={labelClass}>Корпус
                  <select className={inputClass} value={selectedBuilding} onChange={(event) => { const nextRoom = rooms.find((room) => roomCampus(room) === selectedCampus && roomBuildingKey(room) === event.target.value); if (nextRoom) setRoomKey(nextRoom.key) }}>{buildings.map((building) => <option key={building.key} value={building.key}>{building.name}</option>)}</select>
                </label>
                <label className={labelClass}>Аудитория
                  <select className={inputClass} value={roomKey} onChange={(event) => setRoomKey(event.target.value)}>{availableEditorRooms.map((room) => <option key={room.key} value={room.key}>{room.name}</option>)}</select>
                </label>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_132px_132px] gap-3">
                <label className={labelClass}>День недели
                  <select disabled={occurrenceMode === 'single'} className={`${inputClass} disabled:bg-slate-100 disabled:text-slate-600`} value={dayOfWeek} onChange={(event) => setDayOfWeek(Number(event.target.value))}>{DAY_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select>
                </label>
                <label className={labelClass}>Начало<input required type="time" className={inputClass} value={startTime} onChange={(event) => setStartTime(event.target.value)} /></label>
                <label className={labelClass}>Окончание<input required type="time" className={inputClass} value={endTime} onChange={(event) => setEndTime(event.target.value)} /></label>
              </div>
            </div>
          </section>

          <section className="grid gap-3 md:grid-cols-2">
            <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(110px,0.7fr)_minmax(120px,0.8fr)] gap-3 md:col-span-2">
              <label className={labelClass}>Факультет
                <select required className={inputClass} value={selectedLoad?.facultyId ?? ''} onChange={(event) => { const facultyId = Number(event.target.value); const nextLoad = loads.find((load) => load.facultyId === facultyId && loadCourseKey(load) === loadCourseKey(selectedLoad ?? { course: null }) && loadKindKey(load) === loadKindKey(selectedLoad ?? { loadKind: '' }) && load.semester === selectedLoad?.semester) ?? loads.find((load) => load.facultyId === facultyId && loadCourseKey(load) === loadCourseKey(selectedLoad ?? { course: null }) && loadKindKey(load) === loadKindKey(selectedLoad ?? { loadKind: '' })) ?? loads.find((load) => load.facultyId === facultyId); if (nextLoad) setLoadId(nextLoad.id) }}>{faculties.map((faculty) => <option key={faculty.id} value={faculty.id}>{faculty.name}</option>)}</select>
              </label>
              <label className={labelClass}>Курс
                <select required className={inputClass} value={selectedLoad ? loadCourseKey(selectedLoad) : ''} onChange={(event) => { if (!selectedLoad) return; const nextLoad = loads.find((load) => load.facultyId === selectedLoad.facultyId && loadCourseKey(load) === event.target.value && loadKindKey(load) === loadKindKey(selectedLoad) && load.semester === selectedLoad.semester) ?? loads.find((load) => load.facultyId === selectedLoad.facultyId && loadCourseKey(load) === event.target.value && loadKindKey(load) === loadKindKey(selectedLoad)) ?? loads.find((load) => load.facultyId === selectedLoad.facultyId && loadCourseKey(load) === event.target.value); if (nextLoad) setLoadId(nextLoad.id) }}>{courses.map((course) => <option key={course.key} value={course.key}>{course.course == null ? 'Не указан' : course.course}</option>)}</select>
              </label>
              <label className={labelClass}>Уровень
                <select required className={inputClass} value={selectedLoad ? loadKindKey(selectedLoad) : ''} onChange={(event) => { if (!selectedLoad) return; const nextLoad = loads.find((load) => load.facultyId === selectedLoad.facultyId && loadCourseKey(load) === loadCourseKey(selectedLoad) && loadKindKey(load) === event.target.value && load.semester === selectedLoad.semester) ?? loads.find((load) => load.facultyId === selectedLoad.facultyId && loadCourseKey(load) === loadCourseKey(selectedLoad) && loadKindKey(load) === event.target.value); if (nextLoad) setLoadId(nextLoad.id) }}>{educationLevels.map((level) => <option key={level.key} value={level.key}>{level.name}</option>)}</select>
              </label>
            </div>
            <label className={`${labelClass} md:col-span-2`}>Дисциплина<input required className={inputClass} maxLength={500} value={subjectText} onChange={(event) => setSubjectText(event.target.value)} /></label>
            <label className={labelClass}>Тип занятия<input className={inputClass} maxLength={200} value={classTypeText} onChange={(event) => setClassTypeText(event.target.value)} /></label>
            <label className={labelClass}>Преподаватель<input className={inputClass} maxLength={500} value={teacherText} onChange={(event) => setTeacherText(event.target.value)} /></label>
          </section>

          <section className="rounded-md border border-slate-200 p-4">
            <h3 className="mb-2 text-sm font-bold text-slate-800">Группы</h3>
            <div data-group-chip-list className="flex min-h-12 flex-wrap items-center gap-2 rounded-md border border-slate-300 bg-white px-2.5 py-2">
              {isLoadingGroups ? <span className="text-sm text-slate-500">Загрузка групп…</span> : null}
              {!isLoadingGroups && !groups.length ? <span className="text-sm text-slate-400">Группы не указаны</span> : null}
              {!isLoadingGroups ? groups.map((group) => <span key={group.key} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-blue-200 bg-blue-50 pl-2.5 pr-1 text-xs font-semibold text-blue-900">
                <span className="max-w-[240px] truncate">{group.name}</span>
                <button type="button" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-blue-700 hover:bg-blue-200 hover:text-red-700" aria-label={`Удалить группу ${group.name}`} onClick={() => setGroups((current) => current.filter((item) => item.key !== group.key))}><X size={12} /></button>
              </span>) : null}
              <button type="button" disabled={isLoadingGroups} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50" aria-label="Добавить группу" title="Добавить группу" onClick={() => setIsAddGroupOpen(true)}><Plus size={16} /></button>
            </div>
          </section>

          <section className={`grid gap-3 ${occurrenceMode === 'single' ? 'md:grid-cols-3' : 'md:grid-cols-4'}`}>
            <label className={labelClass}>Режим
              <select className={inputClass} value={occurrenceMode} onChange={(event) => setOccurrenceMode(event.target.value as OccurrenceMode)}><option value="regular">Регулярное</option><option value="single">Разовое</option></select>
            </label>
            {occurrenceMode === 'single' ? <>
              <label className={labelClass}>Дата<input required type="date" min={poolDateFrom ?? undefined} max={poolDateTo ?? undefined} className={inputClass} value={exactDate} onChange={(event) => selectExactDate(event.target.value)} /></label>
              <label className={labelClass}>Учебная неделя<input readOnly className={`${inputClass} bg-slate-100 text-slate-600`} value={startWeek} /></label>
            </> : <>
              <label className={labelClass}>Периодичность
                <select className={inputClass} value={weekParity} onChange={(event) => setWeekParity(Number(event.target.value))}><option value={0}>Каждую неделю</option><option value={1}>Верхняя неделя</option><option value={2}>Нижняя неделя</option></select>
              </label>
              <label className={labelClass}>С недели<input type="number" min={1} max={255} className={inputClass} value={startWeek} onChange={(event) => setStartWeek(event.target.value)} /></label>
              <label className={labelClass}>По неделю<input type="number" min={1} max={255} className={inputClass} value={endWeek} onChange={(event) => setEndWeek(event.target.value)} /></label>
            </>}
          </section>
        </div>

        <footer className={`${oneCFooterClassName} flex shrink-0 items-center justify-between gap-3 px-5 py-3`}>
          <div>{lesson ? <button type="button" disabled={isSaving} className="inline-flex h-10 items-center gap-2 rounded-md border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" onClick={() => setConfirmation({ kind: 'delete', message: `Занятие «${lesson.subjectText}» будет удалено без возможности восстановления.` })}><Trash2 size={16} />Удалить</button> : null}</div>
          <div className="flex gap-2"><button type="button" disabled={isSaving} className="h-10 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50" onClick={onClose}>Отмена</button><button type="submit" disabled={isSaving || !loads.length} className="h-10 rounded-md border border-amber-500 bg-amber-400 px-5 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50">{isSaving ? 'Сохранение…' : 'Сохранить'}</button></div>
        </footer>
      </form>
      <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
    </div>
    {isAddGroupOpen ? <AddGroupDialog onClose={() => setIsAddGroupOpen(false)} onAdd={addGroup} /> : null}
    <Alert
      isOpen={confirmation?.kind === 'delete'}
      title="Удалить занятие?"
      message={confirmation?.kind === 'delete' ? confirmation.message : ''}
      type="danger"
      confirmText="Удалить"
      isPending={isSaving}
      onConfirm={() => void remove()}
      onCancel={() => setConfirmation(null)}
    />
    <Alert
      isOpen={confirmation?.kind === 'conflict'}
      title="Обнаружено пересечение"
      message={confirmation?.kind === 'conflict' ? confirmation.message : ''}
      type="warning"
      confirmText="Всё равно сохранить"
      isPending={isSaving}
      onConfirm={() => void submit(true)}
      onCancel={() => setConfirmation(null)}
    />
  </div>
}
