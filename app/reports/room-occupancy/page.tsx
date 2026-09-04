'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Building2,
  CalendarRange,
  Clock3,
  Download,
  Gauge,
  X
} from 'lucide-react'

import AppShell from '@/components/AppShell'
import { OperationMessageCloud } from '@/components/InfoCloud'
import HelpDocumentDialog from '@/components/modals/HelpDocumentDialog'
import {
  buildDemoRoomLessons,
  ROOM_OCCUPANCY_ROWS,
  ROOM_OCCUPANCY_SOURCE_FILE,
  type RoomOccupancyRow
} from '@/lib/mock-room-occupancy'
import { OPEN_PAGE_HELP_EVENT } from '@/lib/pageHelp'

type SortKey = 'room' | 'capacity' | 'lessons' | 'occupiedHours' | 'timeUtilization' | 'avgStudents' | 'capacityUtilization'
type SortDirection = 'asc' | 'desc'

const NUMBER_FORMAT = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

function formatNumber(value: number): string {
  return NUMBER_FORMAT.format(value)
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('ru-RU').format(new Date(`${value}T00:00:00Z`))
}

function ProgressValue({ value, color = 'bg-blue-600' }: { value: number | null; color?: string }) {
  if (value == null) return <span className="text-slate-400" title="Вместимость отсутствует в исходном CSV">—</span>

  return (
    <div className="min-w-[118px]">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-700"><span>{value}%</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} /></div>
    </div>
  )
}

function SortableHeader({ label, sortKey, activeKey, direction, onSort }: {
  label: string
  sortKey: SortKey
  activeKey: SortKey
  direction: SortDirection
  onSort: (key: SortKey) => void
}) {
  const Icon = activeKey !== sortKey ? ArrowUpDown : direction === 'asc' ? ArrowUp : ArrowDown
  return (
    <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-slate-700 hover:text-blue-700" onClick={() => onSort(sortKey)}>
      {label}<Icon size={14} aria-hidden="true" />
    </button>
  )
}

function SummaryCard({ icon: Icon, label, value, note }: {
  icon: typeof Building2
  label: string
  value: string
  note: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div><div className="text-sm font-medium text-slate-500">{label}</div><div className="mt-1 text-2xl font-bold text-slate-950">{value}</div></div>
        <span className="rounded-lg bg-blue-50 p-2 text-blue-700"><Icon size={20} aria-hidden="true" /></span>
      </div>
      <div className="mt-2 text-xs text-slate-500">{note}</div>
    </div>
  )
}

export default function RoomOccupancyPage() {
  const [building, setBuilding] = useState('')
  const [room, setRoom] = useState('')
  const [department, setDepartment] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('timeUtilization')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')
  const [selectedRoom, setSelectedRoom] = useState<RoomOccupancyRow | null>(null)
  const [message, setMessage] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)

  useEffect(() => {
    const openHelp = () => setHelpOpen(true)
    window.addEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
    return () => window.removeEventListener(OPEN_PAGE_HELP_EVENT, openHelp)
  }, [])

  const buildings = useMemo(() => Array.from(new Set(ROOM_OCCUPANCY_ROWS.map((row) => row.building).filter((value): value is string => Boolean(value)))).sort(), [])
  const rooms = useMemo(() => ROOM_OCCUPANCY_ROWS.map((row) => row.room).sort((left, right) => left.localeCompare(right, 'ru', { numeric: true })), [])
  const departments = useMemo(() => Array.from(new Set(ROOM_OCCUPANCY_ROWS.map((row) => row.department).filter((value): value is string => Boolean(value)))).sort(), [])

  const filteredRows = useMemo(() => {
    const filtered = ROOM_OCCUPANCY_ROWS.filter((row) => (
      (!building || row.building === building)
      && (!room || row.room === room)
      && (!department || row.department === department)
    ))
    const direction = sortDirection === 'asc' ? 1 : -1

    return [...filtered].sort((left, right) => {
      const leftValue = left[sortKey]
      const rightValue = right[sortKey]
      if (leftValue == null && rightValue == null) return left.room.localeCompare(right.room, 'ru', { numeric: true })
      if (leftValue == null) return 1
      if (rightValue == null) return -1
      const comparison = typeof leftValue === 'string'
        ? leftValue.localeCompare(String(rightValue), 'ru', { numeric: true })
        : Number(leftValue) - Number(rightValue)
      return comparison === 0 ? left.room.localeCompare(right.room, 'ru', { numeric: true }) : comparison * direction
    })
  }, [building, room, department, sortKey, sortDirection])

  const totals = useMemo(() => {
    const lessons = filteredRows.reduce((sum, row) => sum + row.lessons, 0)
    const occupiedHours = filteredRows.reduce((sum, row) => sum + row.occupiedHours, 0)
    const averageUtilization = filteredRows.length
      ? Math.round(filteredRows.reduce((sum, row) => sum + row.timeUtilization, 0) / filteredRows.length)
      : 0
    return { lessons, occupiedHours, averageUtilization }
  }, [filteredRows])

  const dailyUtilization = useMemo(() => {
    if (!filteredRows.length) return []
    return filteredRows[0].dailyUtilization.map((day, index) => ({
      day: day.day,
      utilization: Math.round(filteredRows.reduce((sum, row) => sum + row.dailyUtilization[index].utilization, 0) / filteredRows.length)
    }))
  }, [filteredRows])

  const inefficientRooms = useMemo(() => filteredRows.filter((row) => (
    row.capacity != null
    && row.capacity >= 200
    && row.timeUtilization >= 60
    && row.capacityUtilization != null
    && row.capacityUtilization <= 45
  )), [filteredRows])

  function handleSort(key: SortKey) {
    if (key === sortKey) setSortDirection((current) => current === 'asc' ? 'desc' : 'asc')
    else {
      setSortKey(key)
      setSortDirection(key === 'room' ? 'asc' : 'desc')
    }
  }

  const selectedLessons = selectedRoom ? buildDemoRoomLessons(selectedRoom) : []

  return (
    <AppShell width="full" showFooter={false} mainClassName="px-4 pb-10 pt-5">
      <section className="mx-auto w-full max-w-[1600px] space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-blue-50 p-2.5 text-blue-700"><BarChart3 size={24} aria-hidden="true" /></span>
              <div><h2 className="text-2xl font-bold text-slate-950">Загруженность аудиторий</h2><p className="text-sm text-slate-600">Анализ использования аудиторного фонда</p></div>
            </div>
            <p className="mt-2 text-xs font-medium text-amber-700">Демонстрационные показатели загрузки</p>
          </div>
          <button type="button" className="inline-flex h-10 items-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50" onClick={() => setMessage('Выгрузка отчета будет доступна в следующей версии')}>
            <Download size={17} aria-hidden="true" />Выгрузить в Excel
          </button>
        </header>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Учебный год<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value="2026/2027" onChange={() => undefined}><option>2026/2027</option></select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Семестр<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value="Осенний" onChange={() => undefined}><option>Осенний</option></select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Период<input className="h-10 rounded-md border border-slate-300 bg-slate-50 px-3 font-normal" value="01.09.2026–31.12.2026" readOnly /></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Корпус<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={building} onChange={(event) => setBuilding(event.target.value)}><option value="">Все корпуса</option>{buildings.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Аудитория<select className="h-10 rounded-md border border-slate-300 bg-white px-3 font-normal" value={room} onChange={(event) => setRoom(event.target.value)}><option value="">Все аудитории</option>{rooms.map((value) => <option key={value}>{value}</option>)}</select></label>
            <label className="grid gap-1 text-sm font-semibold text-slate-700">Факультет / подразделение<select className="h-10 rounded-md border border-slate-300 bg-slate-50 px-3 font-normal text-slate-500" value={department} onChange={(event) => setDepartment(event.target.value)} disabled={!departments.length}><option value="">Нет данных в CSV</option>{departments.map((value) => <option key={value}>{value}</option>)}</select></label>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span>Источник помещений: <b className="text-slate-700">{ROOM_OCCUPANCY_SOURCE_FILE}</b></span>
            <span>Корпус указан пользователем; вместимость в исходном файле отсутствует.</span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard icon={Building2} label="Аудиторий" value={String(filteredRows.length)} note="Реальные аудитории из CSV" />
          <SummaryCard icon={BookOpen} label="Занятий" value={formatNumber(totals.lessons)} note="Демонстрационный показатель" />
          <SummaryCard icon={Clock3} label="Занято часов" value={formatNumber(totals.occupiedHours)} note="Демонстрационный показатель" />
          <SummaryCard icon={Gauge} label="Средняя загрузка" value={`${totals.averageUtilization}%`} note="Средняя загрузка времени" />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
            <div><h3 className="font-bold text-slate-900">Использование аудиторий</h3><p className="text-xs text-slate-500">Нажмите на строку для просмотра демонстрационной детализации</p></div>
            <span className="text-sm text-slate-500">Показано: {filteredRows.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3"><SortableHeader label="Аудитория" sortKey="room" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3">Корпус</th>
                  <th className="px-4 py-3"><SortableHeader label="Вместимость" sortKey="capacity" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3"><SortableHeader label="Занятий" sortKey="lessons" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3"><SortableHeader label="Занято, ч" sortKey="occupiedHours" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3"><SortableHeader label="Загрузка времени" sortKey="timeUtilization" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3"><SortableHeader label="Среднее студентов" sortKey="avgStudents" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                  <th className="px-4 py-3"><SortableHeader label="Заполнение" sortKey="capacityUtilization" activeKey={sortKey} direction={sortDirection} onSort={handleSort} /></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row) => (
                  <tr key={row.room} tabIndex={0} role="button" className="cursor-pointer bg-white transition-colors hover:bg-blue-50/70 focus:bg-blue-50 focus:outline-none" onClick={() => setSelectedRoom(row)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelectedRoom(row) } }}>
                    <td className="px-4 py-3 font-bold text-blue-800">{row.room}</td>
                    <td className="max-w-[240px] px-4 py-3 text-slate-600">{row.building ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600">{row.capacity ?? '—'}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{row.lessons}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{formatNumber(row.occupiedHours)}</td>
                    <td className="px-4 py-3"><ProgressValue value={row.timeUtilization} /></td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">{row.avgStudents}</td>
                    <td className="px-4 py-3"><ProgressValue value={row.capacityUtilization} color="bg-emerald-600" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2"><CalendarRange className="text-blue-700" size={20} /><h3 className="font-bold text-slate-900">Загрузка по дням недели</h3></div>
            <div className="mt-4 space-y-3">
              {dailyUtilization.map((day) => <div key={day.day} className="grid grid-cols-[110px_1fr_42px] items-center gap-3 text-sm"><span className="text-slate-600">{day.day}</span><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-blue-600" style={{ width: `${day.utilization}%` }} /></div><b className="text-right tabular-nums text-slate-800">{day.utilization}%</b></div>)}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2"><Gauge className="text-amber-600" size={20} /><h3 className="font-bold text-slate-900">Низкая эффективность использования</h3></div>
            {inefficientRooms.length ? <div className="mt-4 space-y-2">{inefficientRooms.map((row) => <button type="button" key={row.room} className="flex w-full items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left" onClick={() => setSelectedRoom(row)}><span><b>Аудитория {row.room}</b><small className="block text-amber-800">{row.capacity} мест</small></span><span className="text-right text-sm"><b>{row.timeUtilization}%</b><small className="block">заполнение {row.capacityUtilization}%</small></span></button>)}</div> : <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-600"><b className="block text-slate-800">Недостаточно исходных данных</b><span>В CSV нет вместимости аудиторий, поэтому критерий крупных неэффективно используемых помещений не рассчитывается.</span></div>}
          </section>
        </div>
      </section>

      {selectedRoom ? <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRoom(null) }}>
        <aside role="dialog" aria-modal="true" aria-labelledby="room-occupancy-title" className="h-full w-full max-w-[760px] overflow-y-auto bg-white shadow-2xl">
          <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white/95 px-5 py-4 backdrop-blur">
            <div><div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Демонстрационная детализация</div><h2 id="room-occupancy-title" className="mt-1 text-xl font-bold text-slate-950">Аудитория {selectedRoom.room}</h2><p className="mt-1 text-sm text-slate-500">{selectedRoom.building}{selectedRoom.capacity ? ` · ${selectedRoom.capacity} мест` : ' · вместимость не указана в CSV'}</p></div>
            <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Закрыть детализацию" onClick={() => setSelectedRoom(null)}><X size={22} /></button>
          </div>
          <div className="space-y-5 p-5">
            <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-slate-50 p-3"><small className="text-slate-500">Занятий</small><div className="text-xl font-bold">{selectedRoom.lessons}</div></div><div className="rounded-lg bg-slate-50 p-3"><small className="text-slate-500">Занято часов</small><div className="text-xl font-bold">{formatNumber(selectedRoom.occupiedHours)}</div></div><div className="rounded-lg bg-slate-50 p-3"><small className="text-slate-500">Загрузка времени</small><div className="text-xl font-bold">{selectedRoom.timeUtilization}%</div></div></div>
            <section><h3 className="font-bold text-slate-900">Примеры занятий</h3><p className="mb-3 text-xs text-slate-500">Список создан только для демонстрации интерфейса</p><div className="overflow-x-auto rounded-lg border border-slate-200"><table className="min-w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">Дата</th><th className="px-3 py-2">Время</th><th className="px-3 py-2">Факультет</th><th className="px-3 py-2">Дисциплина</th><th className="px-3 py-2">Группа / поток</th><th className="px-3 py-2">Студентов</th></tr></thead><tbody className="divide-y divide-slate-100">{selectedLessons.map((lesson) => <tr key={`${lesson.date}-${lesson.time}`}><td className="whitespace-nowrap px-3 py-2">{formatDate(lesson.date)}</td><td className="whitespace-nowrap px-3 py-2">{lesson.time}</td><td className="px-3 py-2">{lesson.faculty}</td><td className="px-3 py-2 font-medium">{lesson.subject}</td><td className="px-3 py-2">{lesson.group}</td><td className="px-3 py-2 text-right tabular-nums">{lesson.students}</td></tr>)}</tbody></table></div></section>
            <section><h3 className="mb-3 font-bold text-slate-900">Загрузка по дням недели</h3><div className="space-y-3">{selectedRoom.dailyUtilization.map((day) => <div key={day.day} className="grid grid-cols-[110px_1fr_42px] items-center gap-3 text-sm"><span>{day.day}</span><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-blue-600" style={{ width: `${day.utilization}%` }} /></div><b className="text-right">{day.utilization}%</b></div>)}</div></section>
          </div>
        </aside>
      </div> : null}

      <OperationMessageCloud isVisible={Boolean(message)} message={message} onClose={() => setMessage('')} />
      <HelpDocumentDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Справка: загруженность аудиторий"
        summary="Источник помещений, демонстрационные показатели и работа с отчётом"
        slug="room-occupancy-report"
        frameTitle="Справка по загруженности аудиторий"
      />
    </AppShell>
  )
}
