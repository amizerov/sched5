'use client'

import { useRef, useMemo, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import HelpIconButton from '@/components/HelpIconButton'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'

import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPrimaryButtonClassName,
  oneCSecondaryButtonClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import {
  isValidFreeRoomSearchWindow,
  lessonConflictsWithSearchWindow,
  roomOccupancyAcademicWeek,
  roomOccupancyDateDayOfWeek,
  type FreeRoomSearchWindow
} from '@/lib/room-occupancy-free-room-search'
import { selectMaximumCapacity, selectMinimumCapacity } from '@/lib/room-occupancy-capacity-range'
import type {
  RoomOccupancyBellSlot,
  RoomOccupancyBuilding,
  RoomOccupancyLesson,
  RoomOccupancyRoom,
  RoomOccupancyRoomCapacity
} from './actions'

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье']
const DAY_SHORT_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']

type Props = {
  buildings: RoomOccupancyBuilding[]
  rooms: RoomOccupancyRoom[]
  lessons: RoomOccupancyLesson[]
  bellSlots: RoomOccupancyBellSlot[]
  initialCampusName?: string
  initialBuildingId?: number | null
  poolDateFrom: string | null
  poolDateTo: string | null
  onClose: () => void
  onChoose: (room: RoomOccupancyRoom, capacity: number | null, window: FreeRoomSearchWindow, pairNo: number | null, exactDate: string | null) => void
}

type SearchMode = 'single' | 'regular'

type FreeRoomSearchResult = {
  room: RoomOccupancyRoom
  building: RoomOccupancyBuilding | undefined
  seats: number | null
  typeName: string
}

const CAPACITY_LIMITS = [10, 20, 30, 50, 70, 100, 150, 200, 250, 300, 500]

function campusName(building: RoomOccupancyBuilding | undefined): string {
  return building?.campusName.trim() || 'Не определён'
}

function capacityForType(room: RoomOccupancyRoom, typeId: number): RoomOccupancyRoomCapacity | null {
  const capacityTypes = room.capacityTypes ?? []
  if (!typeId) return capacityTypes.find((capacity) => capacity.isPrimary) ?? capacityTypes[0] ?? null
  return capacityTypes.find((capacity) => capacity.typeId === typeId) ?? null
}

function todayIso(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function monthStart(value: string): string {
  return `${value.slice(0, 7)}-01`
}

function shiftMonth(value: string, offset: number): string {
  const [year, month] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1 + offset, 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`
}

function calendarDates(value: string): Array<{ iso: string; day: number; inMonth: boolean }> {
  const [year, month] = value.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1, 1))
  const gridStart = new Date(first)
  gridStart.setUTCDate(1 - ((first.getUTCDay() + 6) % 7))
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart)
    date.setUTCDate(gridStart.getUTCDate() + index)
    const iso = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
    return { iso, day: date.getUTCDate(), inMonth: date.getUTCMonth() === month - 1 }
  })
}

function calendarMonthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)))
}

function selectedDateLabel(value: string): string {
  if (!value) return 'Дата не выбрана'
  const [year, month, day] = value.split('-').map(Number)
  return new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day)))
}

function FreeRoomSearchParameters({ children }: { children: ReactNode }) {
  return <section className="grid gap-3 rounded-md border border-slate-200 bg-slate-50 p-4">{children}</section>
}

function FreeRoomSearchResults({ results, searchWindow, pairNo, exactDate, onChoose }: {
  results: FreeRoomSearchResult[]
  searchWindow: FreeRoomSearchWindow
  pairNo: number | null
  exactDate: string | null
  onChoose: Props['onChoose']
}) {
  return <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-slate-200">
    <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
      <h3 className="text-sm font-bold text-slate-800">Свободные аудитории</h3>
      <span className="text-xs text-slate-500">Найдено: {results.length}</span>
    </div>
    {results.length ? <div className="min-h-0 flex-1 divide-y divide-slate-200 overflow-auto">{results.map((result) => <div key={result.room.id} className="flex items-center gap-4 px-4 py-3 hover:bg-amber-50/40">
      <div className="min-w-0 flex-1"><p className="font-bold text-[#123b67]">Ауд. {result.room.name}</p><p className="truncate text-xs text-slate-500">{campusName(result.building)} · {result.building?.name || `Здание #${result.room.buildingId}`}</p><p className="mt-0.5 text-xs text-slate-600">{result.seats == null ? 'Вместимость неизвестна' : `${result.seats} мест`}{result.typeName ? ` · ${result.typeName}` : ''}</p></div>
      <button type="button" className={oneCPrimaryButtonClassName} onClick={() => onChoose(result.room, result.seats, searchWindow, pairNo, exactDate)}>Создать</button>
    </div>)}</div> : <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-10 text-center text-sm text-slate-500">Свободные аудитории по заданным условиям не найдены.</div>}
  </section>
}

function FreeRoomDatePicker({ calendarMonth, minimumCalendarMonth, maximumCalendarMonth, dates, highlightedDayOfWeek, selectedDate, poolDateFrom, poolDateTo, onPreviousMonth, onNextMonth, onSelect, onClose }: {
  calendarMonth: string
  minimumCalendarMonth: string | null
  maximumCalendarMonth: string | null
  dates: Array<{ iso: string; day: number; inMonth: boolean }>
  highlightedDayOfWeek: number
  selectedDate: string
  poolDateFrom: string | null
  poolDateTo: string | null
  onPreviousMonth: () => void
  onNextMonth: () => void
  onSelect: (date: string) => void
  onClose: () => void
}) {
  const initialWindowState = useMemo(() => ({ x: 0, y: 0, width: 380, height: 480 }), [])
  const { windowStyle, handleHeaderMouseDown } = useWindowChrome({
    defaultState: initialWindowState,
    minWidth: 380,
    minHeight: 480,
    storageKey: 'roomOccupancyFreeRoomDatePickerDialog'
  })

  return <div className="fixed inset-0 z-[80]" role="presentation">
    <div className="absolute inset-0 bg-slate-950/15" onMouseDown={onClose} />
    <div role="dialog" aria-modal="true" aria-labelledby="free-room-date-picker-title" style={windowStyle} className={`${oneCWindowClassName} flex flex-col overflow-hidden`}>
      <header className={`${oneCHeaderClassName} flex items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
        <h2 id="free-room-date-picker-title" className="flex items-center gap-2 text-base font-bold text-slate-900"><CalendarDays size={18} />Выбор даты</h2>
        <button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-white/70" onClick={onClose} aria-label="Закрыть календарь"><X size={18} /></button>
      </header>
      <div className="min-h-0 flex-1 p-4">
        <div className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
            <button type="button" className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:text-slate-300" disabled={minimumCalendarMonth != null && calendarMonth <= minimumCalendarMonth} onClick={onPreviousMonth} aria-label="Предыдущий месяц"><ChevronLeft size={17} /></button>
            <strong className="text-sm capitalize text-slate-800">{calendarMonthLabel(calendarMonth)}</strong>
            <button type="button" className="rounded p-1 text-slate-600 hover:bg-slate-200 disabled:text-slate-300" disabled={maximumCalendarMonth != null && calendarMonth >= maximumCalendarMonth} onClick={onNextMonth} aria-label="Следующий месяц"><ChevronRight size={17} /></button>
          </div>
          <div className="grid grid-cols-7 border-b border-slate-100 px-2 py-1.5 text-center text-[11px] font-semibold text-slate-500">{DAY_SHORT_NAMES.map((name) => <span key={name}>{name}</span>)}</div>
          <div className="grid grid-cols-7 gap-1 p-2">
            {dates.map((date) => {
              const highlighted = roomOccupancyDateDayOfWeek(date.iso) === highlightedDayOfWeek
              const withinPool = (!poolDateFrom || date.iso >= poolDateFrom) && (!poolDateTo || date.iso <= poolDateTo)
              const selectable = date.inMonth && withinPool
              const selected = date.iso === selectedDate
              return <button key={date.iso} type="button" disabled={!selectable} onClick={() => onSelect(date.iso)} className={`h-8 rounded text-xs font-semibold transition-colors ${!date.inMonth ? 'invisible' : selected ? 'bg-[#3b7fb3] text-white shadow-sm' : !selectable ? 'text-slate-300' : highlighted ? 'border border-amber-300 bg-amber-50 text-[#7a5200] hover:bg-amber-100' : 'text-slate-700 hover:bg-slate-100'}`} title={selectable ? `Выбрать: ${selectedDateLabel(date.iso)}` : undefined}>{date.day}</button>
            })}
          </div>
          <p className="border-t border-slate-100 bg-amber-50/50 px-3 py-2 text-center text-xs text-slate-600">Выделены даты: {DAY_NAMES[highlightedDayOfWeek - 1]}</p>
        </div>
      </div>
      <footer className={`${oneCFooterClassName} flex justify-end px-4 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={onClose}>Закрыть</button>
      </footer>
    </div>
  </div>
}

export default function FreeRoomSearchDialog({ buildings, rooms, lessons, bellSlots, initialCampusName = '', initialBuildingId = null, poolDateFrom, poolDateTo, onClose, onChoose }: Props) {
  const initialWindowState = useMemo(() => ({ x: 300, y: 70, width: 608, height: 480 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 608,
    minHeight: 480,
    storageKey: 'roomOccupancyFreeRoomSearchDialogV3'
  })
  const buildingsById = useMemo(() => new Map(buildings.map((building) => [building.id, building])), [buildings])
  const campuses = useMemo(() => [...new Set(buildings.map((building) => campusName(building)))].sort((left, right) => left.localeCompare(right, 'ru')), [buildings])
  const firstSlot = bellSlots[0]
  const [selectedCampus, setSelectedCampus] = useState(initialCampusName)
  const [selectedBuildingId, setSelectedBuildingId] = useState(initialBuildingId ?? 0)
  const [capacityTypeId, setCapacityTypeId] = useState(0)
  const [minimumCapacity, setMinimumCapacity] = useState(0)
  const [maximumCapacity, setMaximumCapacity] = useState(0)
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [startTime, setStartTime] = useState(firstSlot?.startTime ?? '09:00')
  const [endTime, setEndTime] = useState(firstSlot?.endTime ?? '10:30')
  const [mode, setMode] = useState<SearchMode>('regular')
  const [weekParity, setWeekParity] = useState(0)
  const [singleDate, setSingleDate] = useState('')
  const [calendarMonth, setCalendarMonth] = useState(monthStart(poolDateFrom ?? todayIso()))
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [startWeek, setStartWeek] = useState('')
  const [endWeek, setEndWeek] = useState('')
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')

  const availableBuildings = useMemo(() => buildings.filter((building) => !selectedCampus || campusName(building) === selectedCampus), [buildings, selectedCampus])
  const capacityTypes = useMemo(() => {
    const result = new Map<number, { id: number; name: string }>()
    for (const room of rooms) {
      for (const capacity of room.capacityTypes ?? []) result.set(capacity.typeId, { id: capacity.typeId, name: capacity.typeName })
    }
    return [...result.values()].sort((left, right) => left.name.localeCompare(right.name, 'ru'))
  }, [rooms])

  const searchWindow = useMemo<FreeRoomSearchWindow>(() => {
    const week = mode === 'single' ? roomOccupancyAcademicWeek(singleDate, poolDateFrom) : null
    return {
      dayOfWeek,
      startTime,
      endTime,
      weekParity: mode === 'single' ? 0 : weekParity,
      startWeek: mode === 'single' ? week : (startWeek ? Number(startWeek) : null),
      endWeek: mode === 'single' ? week : (endWeek ? Number(endWeek) : null)
    }
  }, [dayOfWeek, endTime, endWeek, mode, poolDateFrom, singleDate, startTime, startWeek, weekParity])

  const visibleCalendarDates = useMemo(() => calendarDates(calendarMonth), [calendarMonth])
  const minimumCalendarMonth = poolDateFrom ? monthStart(poolDateFrom) : null
  const maximumCalendarMonth = poolDateTo ? monthStart(poolDateTo) : null

  const results = useMemo(() => {
    if (!hasSearched || !isValidFreeRoomSearchWindow(searchWindow)) return []
    return rooms.flatMap((room) => {
      const building = buildingsById.get(room.buildingId)
      if (selectedCampus && campusName(building) !== selectedCampus) return []
      if (selectedBuildingId && room.buildingId !== selectedBuildingId) return []
      const selectedCapacity = capacityForType(room, capacityTypeId)
      if (capacityTypeId && !selectedCapacity) return []
      const seats = selectedCapacity?.seats ?? room.capacity
      if (minimumCapacity > 0 && (seats == null || seats < minimumCapacity)) return []
      if (maximumCapacity > 0 && (seats == null || seats > maximumCapacity)) return []
      const occupied = lessons.some((lesson) => lesson.roomId === room.id && lessonConflictsWithSearchWindow(lesson, searchWindow))
      return occupied ? [] : [{ room, building, seats, typeName: selectedCapacity?.typeName ?? '' }]
    }).sort((left, right) => (left.seats ?? Number.MAX_SAFE_INTEGER) - (right.seats ?? Number.MAX_SAFE_INTEGER) || left.room.name.localeCompare(right.room.name, 'ru', { numeric: true }))
  }, [buildingsById, capacityTypeId, hasSearched, lessons, maximumCapacity, minimumCapacity, rooms, searchWindow, selectedBuildingId, selectedCampus])

  const handleMinimumCapacityChange = (nextMinimum: number) => {
    const nextRange = selectMinimumCapacity(nextMinimum, maximumCapacity)
    setMinimumCapacity(nextRange.minimumCapacity)
    setMaximumCapacity(nextRange.maximumCapacity)
    setHasSearched(false)
  }

  const handleMaximumCapacityChange = (nextMaximum: number) => {
    const nextRange = selectMaximumCapacity(minimumCapacity, nextMaximum)
    setMinimumCapacity(nextRange.minimumCapacity)
    setMaximumCapacity(nextRange.maximumCapacity)
    setHasSearched(false)
  }

  const runSearch = () => {
    if (mode === 'single' && (!singleDate || roomOccupancyDateDayOfWeek(singleDate) !== dayOfWeek || searchWindow.startWeek == null)) {
      setError(`Выберите в календаре дату, которая приходится на ${DAY_NAMES[dayOfWeek - 1].toLocaleLowerCase('ru-RU')}.`)
      setHasSearched(false)
      return
    }
    if (!isValidFreeRoomSearchWindow(searchWindow)) {
      setError('Укажите корректный интервал: время окончания должно быть позже начала.')
      setHasSearched(false)
      return
    }
    if (searchWindow.startWeek != null && searchWindow.endWeek != null && searchWindow.startWeek > searchWindow.endWeek) {
      setError('Начальная неделя не может быть позже конечной.')
      setHasSearched(false)
      return
    }
    setError('')
    setHasSearched(true)
  }

  const inputClass = 'h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100'
  const compactInputClass = 'h-10 w-[112px] rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-400'
  const contentSelectClass = 'h-10 min-w-[132px] max-w-full [field-sizing:content] rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100'
  const labelClass = 'grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600'
  const locationRowGridClass = 'grid gap-3 md:grid-cols-[260px_260px]'
  const rowGridClass = 'grid gap-3 md:grid-cols-[260px_minmax(0,1fr)]'
  const pairNo = bellSlots.find((slot) => slot.startTime === startTime && slot.endTime === endTime)?.pairNo ?? null

  return <div className="fixed inset-0 z-[70]" role="presentation">
    <div className="absolute inset-0 bg-slate-950/25" onMouseDown={onClose} />
    <div role="dialog" aria-modal="true" aria-labelledby="free-room-search-title" className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden`} ref={dialogRef} style={windowStyle}>
      <header className={`${oneCHeaderClassName} flex shrink-0 items-start justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
        <div>
          <h2 id="free-room-search-title" className="flex items-center gap-2 text-lg font-bold text-slate-900"><Search size={19} />Поиск свободной аудитории</h2>
          <p className="mt-0.5 text-xs text-slate-500">Свободные помещения активного пула загрузки</p>
        </div>
        <div className="flex shrink-0 items-center gap-1" data-no-window-drag>
          <HelpIconButton onClick={() => setHelpOpen(true)} title="Справка по поиску свободных аудиторий" />
          <button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-white/70" onClick={onClose} aria-label="Закрыть" data-no-window-drag><X size={20} /></button>
        </div>
      </header>

      <div className={`min-h-0 flex-1 p-5 ${hasSearched ? 'flex overflow-hidden' : 'overflow-auto'}`}>
        {hasSearched ? <FreeRoomSearchResults results={results} searchWindow={searchWindow} pairNo={pairNo} exactDate={mode === 'single' ? singleDate : null} onChoose={onChoose} /> : <>
        <FreeRoomSearchParameters>
          <div className={locationRowGridClass}>
            <label className={labelClass}>Кампус
              <select className={inputClass} value={selectedCampus} onChange={(event) => { setSelectedCampus(event.target.value); setSelectedBuildingId(0); setHasSearched(false) }}><option value="">Все кампусы</option>{campuses.map((campus) => <option key={campus} value={campus}>{campus}</option>)}</select>
            </label>
            <label className={labelClass}>Здание
              <select className={inputClass} value={selectedBuildingId || ''} onChange={(event) => { setSelectedBuildingId(Number(event.target.value)); setHasSearched(false) }}><option value="">Все здания</option>{availableBuildings.map((building) => <option key={building.id} value={building.id}>{building.name}{building.shortName && building.shortName !== building.name ? ` (${building.shortName})` : ''}</option>)}</select>
            </label>
          </div>

          <div className={rowGridClass}>
            <label className={labelClass}>Тип аудитории
              <select className={inputClass} value={capacityTypeId} onChange={(event) => { setCapacityTypeId(Number(event.target.value)); setHasSearched(false) }}><option value={0}>Любой тип</option>{capacityTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select>
            </label>
            <div className={labelClass}>
              <span>Вместимость</span>
              <div className="flex items-center gap-2">
                <select aria-label="Мест от" className={compactInputClass} value={minimumCapacity} onChange={(event) => handleMinimumCapacityChange(Number(event.target.value))}>
                  <option value={0}>От —</option>
                  {CAPACITY_LIMITS.map((limit) => <option key={limit} value={limit}>От {limit}</option>)}
                </select>
                <span className="text-sm font-normal text-slate-500">—</span>
                <select aria-label="Мест до" className={compactInputClass} value={maximumCapacity} onChange={(event) => handleMaximumCapacityChange(Number(event.target.value))}>
                  <option value={0}>До —</option>
                  {CAPACITY_LIMITS.map((limit) => <option key={limit} value={limit}>До {limit}</option>)}
                </select>
              </div>
            </div>
          </div>

          <div className={rowGridClass}>
            <label className={labelClass}>День недели
              <select className={inputClass} value={dayOfWeek} onChange={(event) => { const nextDay = Number(event.target.value); setDayOfWeek(nextDay); if (singleDate && roomOccupancyDateDayOfWeek(singleDate) !== nextDay) setSingleDate(''); setHasSearched(false) }}>{DAY_NAMES.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}</select>
            </label>
            <div className={labelClass}>
              <span>Время</span>
              <div className="flex items-center gap-2">
                <input aria-label="Время начала" className={compactInputClass} type="time" value={startTime} onChange={(event) => { setStartTime(event.target.value); setHasSearched(false) }} />
                <span className="text-sm font-normal text-slate-500">—</span>
                <input aria-label="Время окончания" className={compactInputClass} type="time" value={endTime} onChange={(event) => { setEndTime(event.target.value); setHasSearched(false) }} />
              </div>
            </div>
          </div>

          {mode === 'regular' ? <div className={rowGridClass}>
            <div className="grid min-w-0 grid-cols-[112px_minmax(0,1fr)] gap-2">
              <label className={labelClass}>Режим
                <select className={inputClass} value={mode} onChange={(event) => { setMode(event.target.value as SearchMode); setHasSearched(false) }}><option value="regular">Регулярное</option><option value="single">Разовое</option></select>
              </label>
              <label className={labelClass}>Периодичность
                <select className={inputClass} value={weekParity} onChange={(event) => { setWeekParity(Number(event.target.value)); setHasSearched(false) }}><option value={0}>Каждую нед.</option><option value={1}>Верхняя нед.</option><option value={2}>Нижняя нед.</option></select>
              </label>
            </div>
            <div className={labelClass}>
              <span>Недели</span>
              <div className="flex items-center gap-2">
                <input aria-label="Неделя с" className={compactInputClass} type="number" min={1} max={255} value={startWeek} onChange={(event) => { setStartWeek(event.target.value); setHasSearched(false) }} placeholder="с —" />
                <span className="text-sm font-normal text-slate-500">—</span>
                <input aria-label="Неделя по" className={compactInputClass} type="number" min={1} max={255} value={endWeek} onChange={(event) => { setEndWeek(event.target.value); setHasSearched(false) }} placeholder="по —" />
              </div>
            </div>
          </div> : <>
            <div className={rowGridClass}>
              <label className={labelClass}>Режим
                <select className={contentSelectClass} value={mode} onChange={(event) => { setMode(event.target.value as SearchMode); setHasSearched(false) }}><option value="regular">Регулярное</option><option value="single">Разовое</option></select>
              </label>
              <div className={labelClass}>
                <span>Точная дата</span>
                <button type="button" className="flex h-10 items-center justify-between gap-3 rounded-md border border-slate-300 bg-white px-3 text-left text-sm font-normal normal-case text-slate-900 outline-none hover:bg-slate-50 focus:border-blue-600 focus:ring-2 focus:ring-blue-100" onClick={() => { setCalendarMonth(monthStart(singleDate || poolDateFrom || todayIso())); setDatePickerOpen(true) }}>
                  <span className="truncate">{selectedDateLabel(singleDate)}</span><CalendarDays className="shrink-0 text-slate-500" size={17} />
                </button>
              </div>
            </div>
          </>}
        </FreeRoomSearchParameters>

        {error ? <p className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
        </>}
      </div>

      {hasSearched ? <footer className={`${oneCFooterClassName} flex shrink-0 items-center justify-between gap-2 px-5 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={() => setHasSearched(false)}><ChevronLeft size={16} />Назад к поиску</button>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={onClose}>Закрыть</button>
      </footer> : <footer className={`${oneCFooterClassName} flex shrink-0 items-center justify-end gap-2 px-5 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={onClose}>Закрыть</button>
        <button type="button" className={oneCPrimaryButtonClassName} onClick={runSearch}><Search size={16} />Найти</button>
      </footer>}
      <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
    </div>
    {datePickerOpen ? <FreeRoomDatePicker
      calendarMonth={calendarMonth}
      minimumCalendarMonth={minimumCalendarMonth}
      maximumCalendarMonth={maximumCalendarMonth}
      dates={visibleCalendarDates}
      highlightedDayOfWeek={dayOfWeek}
      selectedDate={singleDate}
      poolDateFrom={poolDateFrom}
      poolDateTo={poolDateTo}
      onPreviousMonth={() => setCalendarMonth((current) => shiftMonth(current, -1))}
      onNextMonth={() => setCalendarMonth((current) => shiftMonth(current, 1))}
      onSelect={(date) => {
        const selectedDayOfWeek = roomOccupancyDateDayOfWeek(date)
        setSingleDate(date)
        if (selectedDayOfWeek != null) setDayOfWeek(selectedDayOfWeek)
        setHasSearched(false)
        setError('')
        setDatePickerOpen(false)
      }}
      onClose={() => setDatePickerOpen(false)}
    /> : null}
    <HelpDocumentDialog
      open={helpOpen}
      onClose={() => setHelpOpen(false)}
      title="Справка: поиск свободной аудитории"
      summary="Параметры поиска, разовый и регулярный режимы, результаты и создание занятия"
      slug="free-room-search"
      frameTitle="Справка по поиску свободных аудиторий"
    />
  </div>
}
