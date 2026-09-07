'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'

import {
  getRoomEditorData,
  saveRoomEditorData,
  type RoomEditorData,
  type SaveRoomInput
} from './roomActions'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'

type RoomEditorDialogProps = {
  roomId: number | null
  onClose: () => void
  onSaved: (room: RoomEditorData) => void
}

type RoomEditorForm = {
  roomNumber: string
  roomName: string
  floorMin: string
  floorMax: string
  area: string
  facultyId: string
  isFitForDisabled: boolean
  comment: string
  capacity: string
}

const inputClassName = 'h-10 w-full rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm text-[#111827] outline-none transition-colors focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9] disabled:text-[#64748b]'
const labelClassName = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#475569]'

function toForm(room: RoomEditorData): RoomEditorForm {
  return {
    roomNumber: room.room_number || '',
    roomName: room.room_name || '',
    floorMin: room.floor_min == null ? '' : String(room.floor_min),
    floorMax: room.floor_max == null ? '' : String(room.floor_max),
    area: room.area == null ? '' : String(room.area),
    facultyId: room.msu_faculty_id == null ? '' : String(room.msu_faculty_id),
    isFitForDisabled: room.is_fit_for_disabled,
    comment: room.comment || '',
    capacity: room.capacity == null ? '' : String(room.capacity)
  }
}

function optionalNumber(value: string): number | null {
  const normalized = value.trim()
  return normalized ? Number(normalized.replace(',', '.')) : null
}

export default function RoomEditorDialog({ roomId, onClose, onSaved }: RoomEditorDialogProps) {
  const initialWindowState = useMemo(() => ({ x: 410, y: 110, width: 720, height: 620 }), [])
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: initialWindowState,
    minWidth: 600,
    minHeight: 500,
    storageKey: 'audfond.roomEditorDialog'
  })
  const [room, setRoom] = useState<RoomEditorData | null>(null)
  const [form, setForm] = useState<RoomEditorForm | null>(null)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (roomId == null) return
    let cancelled = false
    setIsLoading(true)
    setRoom(null)
    setForm(null)
    setMessage('')

    getRoomEditorData(roomId)
      .then((result) => {
        if (cancelled) return
        if (!result.success) {
          setMessage(result.message)
          return
        }
        setRoom(result.room)
        setForm(toForm(result.room))
      })
      .catch(() => {
        if (!cancelled) setMessage('Не удалось загрузить аудиторию.')
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => { cancelled = true }
  }, [roomId])

  useEffect(() => {
    if (roomId == null) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isPending, onClose, roomId])

  if (roomId == null) return null

  const updateField = <K extends keyof RoomEditorForm>(field: K, value: RoomEditorForm[K]) => {
    setForm((current) => current ? { ...current, [field]: value } : current)
    setMessage('')
  }

  const handleSubmit = () => {
    if (!room || !form || isPending) return

    const input: SaveRoomInput = {
      roomId: room.room_id,
      version: room.version,
      roomNumber: form.roomNumber,
      roomName: form.roomName,
      floorMin: optionalNumber(form.floorMin),
      floorMax: optionalNumber(form.floorMax),
      area: optionalNumber(form.area),
      facultyId: optionalNumber(form.facultyId),
      isFitForDisabled: form.isFitForDisabled,
      comment: form.comment,
      primaryCapacityPivotId: room.primary_capacity_pivot_id,
      capacity: optionalNumber(form.capacity)
    }

    startTransition(async () => {
      const result = await saveRoomEditorData(input)
      if (!result.success) {
        setMessage(result.message)
        return
      }
      onSaved(result.room)
      onClose()
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center" role="dialog" aria-modal="true" aria-labelledby="room-editor-title">
      <div className="absolute inset-0 bg-slate-900/20" onClick={() => { if (!isPending) onClose() }} />
      <div className={`${oneCWindowClassName} relative z-10 flex flex-col overflow-hidden select-none`} style={windowStyle}>
        <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <div className="min-w-0">
            <h2 id="room-editor-title" className="truncate text-lg font-semibold text-[#111827]">Редактор аудитории</h2>
            <p className="mt-0.5 truncate text-xs text-[#64748b]">
              {room ? `${room.building_name} • ID ${room.room_id}` : `Аудитория ID ${roomId}`}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={isPending} className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-50" title="Закрыть">×</button>
        </div>

        <div className="flex-1 overflow-auto bg-white p-4">
          {isLoading ? <div className="py-16 text-center text-sm text-[#64748b]">Загрузка аудитории…</div> : null}

          {!isLoading && form && room ? (
            <div className="space-y-4">
              <div className={`${oneCPanelClassName} rounded-sm p-3`}>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="room-editor-number" className={labelClassName}>Номер аудитории</label>
                    <input id="room-editor-number" value={form.roomNumber} maxLength={50} onChange={(event) => updateField('roomNumber', event.target.value)} className={inputClassName} autoFocus />
                  </div>
                  <div>
                    <label htmlFor="room-editor-name" className={labelClassName}>Название</label>
                    <input id="room-editor-name" value={form.roomName} maxLength={100} onChange={(event) => updateField('roomName', event.target.value)} className={inputClassName} />
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="room-editor-floor-min" className={labelClassName}>Нижний этаж</label>
                  <input id="room-editor-floor-min" type="number" step="1" value={form.floorMin} onChange={(event) => updateField('floorMin', event.target.value)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="room-editor-floor-max" className={labelClassName}>Верхний этаж</label>
                  <input id="room-editor-floor-max" type="number" step="1" value={form.floorMax} onChange={(event) => updateField('floorMax', event.target.value)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="room-editor-area" className={labelClassName}>Площадь, м²</label>
                  <input id="room-editor-area" type="number" min="0" step="0.01" value={form.area} onChange={(event) => updateField('area', event.target.value)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="room-editor-capacity" className={labelClassName}>Основная вместимость</label>
                  <input id="room-editor-capacity" type="number" min="0" step="1" value={form.capacity} onChange={(event) => updateField('capacity', event.target.value)} className={inputClassName} disabled={room.primary_capacity_pivot_id == null} />
                  {room.primary_capacity_pivot_id == null ? <p className="mt-1 text-xs text-[#64748b]">Основной тип мест не задан в каталоге.</p> : null}
                </div>
              </div>

              <div>
                <label htmlFor="room-editor-faculty" className={labelClassName}>Факультет</label>
                <select id="room-editor-faculty" value={form.facultyId} onChange={(event) => updateField('facultyId', event.target.value)} className={inputClassName}>
                  <option value="">Не указан</option>
                  {room.faculties.map((faculty) => (
                    <option key={faculty.id} value={faculty.id}>{faculty.name}{faculty.abbreviation ? ` (${faculty.abbreviation})` : ''}</option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-3 rounded-sm border border-[#d7dde5] bg-[#f8fafc] px-3 py-2.5 text-sm font-medium text-[#111827]">
                <input type="checkbox" checked={form.isFitForDisabled} onChange={(event) => updateField('isFitForDisabled', event.target.checked)} className="h-4 w-4 rounded border-[#aeb8c4] text-[#3b7fb3]" />
                Аудитория доступна для маломобильных посетителей
              </label>

              <div>
                <label htmlFor="room-editor-comment" className={labelClassName}>Комментарий</label>
                <textarea id="room-editor-comment" value={form.comment} maxLength={255} onChange={(event) => updateField('comment', event.target.value)} className="min-h-24 w-full resize-y rounded-sm border border-[#aeb8c4] bg-white px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b]" />
              </div>
            </div>
          ) : null}

          {message ? <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{message}</div> : null}
        </div>

        <div className={`${oneCFooterClassName} flex items-center justify-end gap-2 px-4 py-3`}>
          <button type="button" onClick={onClose} disabled={isPending} className="h-9 rounded-sm border border-[#aeb8c4] bg-white px-5 text-sm font-semibold text-[#111827] hover:bg-[#f8fafc] disabled:cursor-not-allowed disabled:opacity-50">Отмена</button>
          <button type="button" onClick={handleSubmit} disabled={!form || isLoading || isPending} className="h-9 rounded-sm border border-[#b58a00] bg-[#f0c419] px-5 text-sm font-semibold text-[#2b2410] hover:bg-[#e5b914] disabled:cursor-not-allowed disabled:opacity-50">{isPending ? 'Сохранение…' : 'Сохранить'}</button>
        </div>
        <ResizeHandles onMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  )
}
