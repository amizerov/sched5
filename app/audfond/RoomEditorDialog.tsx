'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'

import {
  getNewRoomEditorData,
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
  newBuilding?: { id: number; name: string } | null
  layerClassName?: string
  onClose: () => void
  onSaved: (room: RoomEditorData) => void
}

type RoomEditorForm = {
  campusName: string
  buildingId: string
  roomNumber: string
  roomName: string
  area: string
  floor: string
  facultyId: string
  comment: string
  capacityTypeId: string
  capacity: string
}

const inputClassName = 'h-10 w-full rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm text-[#111827] outline-none transition-colors focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9] disabled:text-[#64748b]'
const labelClassName = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#475569]'

function toForm(room: RoomEditorData): RoomEditorForm {
  const currentBuilding = room.buildings?.find((building) => building.id === room.building_id)
  return {
    campusName: currentBuilding?.campusName.trim() || 'Не определён',
    buildingId: String(room.building_id),
    roomNumber: room.room_number || '',
    roomName: room.room_name || '',
    area: room.area == null ? '' : String(room.area),
    floor: room.floor_min == null ? (room.floor_max == null ? '' : String(room.floor_max)) : String(room.floor_min),
    facultyId: room.msu_faculty_id == null ? '' : String(room.msu_faculty_id),
    comment: room.comment || '',
    capacityTypeId: room.capacity_type_id == null ? '' : String(room.capacity_type_id),
    capacity: room.capacity == null ? '' : String(room.capacity)
  }
}

function optionalNumber(value: string): number | null {
  const normalized = value.trim()
  return normalized ? Number(normalized.replace(',', '.')) : null
}

export default function RoomEditorDialog({ roomId, newBuilding = null, layerClassName = 'z-50', onClose, onSaved }: RoomEditorDialogProps) {
  const initialWindowState = useMemo(() => ({ x: 410, y: 110, width: 600, height: 544 }), [])
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: initialWindowState,
    minWidth: 600,
    minHeight: 544,
    storageKey: 'audfond.roomEditorDialog.v2'
  })
  const [room, setRoom] = useState<RoomEditorData | null>(null)
  const [form, setForm] = useState<RoomEditorForm | null>(null)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (roomId == null && newBuilding == null) return
    let cancelled = false
    setIsLoading(true)
    setRoom(null)
    setForm(null)
    setMessage('')

    const loadAction = roomId != null
      ? getRoomEditorData(roomId)
      : getNewRoomEditorData(newBuilding!.id)

    loadAction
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
  }, [newBuilding?.id, roomId])

  useEffect(() => {
    if (roomId == null && newBuilding == null) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isPending, newBuilding?.id, onClose, roomId])

  if (roomId == null && newBuilding == null) return null

  const buildingOptions = room
    ? room.buildings?.length
      ? room.buildings
      : [{ id: room.building_id, name: room.building_name, shortName: '', campusName: '' }]
    : []
  const campusOptions = [...new Set(buildingOptions.map((building) => building.campusName.trim() || 'Не определён'))]
    .sort((left, right) => left.localeCompare(right, 'ru'))
  const selectedCampusName = form?.campusName || campusOptions[0] || 'Не определён'
  const visibleBuildingOptions = buildingOptions.filter(
    (building) => (building.campusName.trim() || 'Не определён') === selectedCampusName
  )
  const selectedBuilding = form
    ? buildingOptions.find((building) => String(building.id) === form.buildingId) ?? null
    : null

  const updateField = <K extends keyof RoomEditorForm>(field: K, value: RoomEditorForm[K]) => {
    setForm((current) => current ? { ...current, [field]: value } : current)
    setMessage('')
  }

  const updateCampus = (campusName: string) => {
    const firstBuilding = buildingOptions.find(
      (building) => (building.campusName.trim() || 'Не определён') === campusName
    )
    setForm((current) => current ? {
      ...current,
      campusName,
      buildingId: firstBuilding ? String(firstBuilding.id) : ''
    } : current)
    setMessage('')
  }

  const handleSubmit = () => {
    if (!room || !form || isPending) return

    const input: SaveRoomInput = {
      roomId: room.room_id > 0 ? room.room_id : null,
      buildingId: Number(form.buildingId),
      version: room.version,
      roomNumber: form.roomNumber,
      roomName: form.roomName,
      area: optionalNumber(form.area),
      floor: optionalNumber(form.floor),
      facultyId: optionalNumber(form.facultyId),
      comment: form.comment,
      primaryCapacityPivotId: room.primary_capacity_pivot_id,
      capacityTypeId: optionalNumber(form.capacityTypeId),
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
    <div className={`fixed inset-0 ${layerClassName} flex items-start justify-center`} role="dialog" aria-modal="true" aria-labelledby="room-editor-title">
      <div className="absolute inset-0 bg-slate-900/20" onClick={() => { if (!isPending) onClose() }} />
      <div className={`${oneCWindowClassName} relative z-10 flex flex-col overflow-hidden select-none`} style={windowStyle}>
        <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
          <div className="min-w-0">
            <h2 id="room-editor-title" className="truncate text-lg font-semibold text-[#111827]">{roomId == null ? 'Добавление аудитории' : 'Редактор аудитории'}</h2>
            <p className="mt-0.5 truncate text-xs text-[#64748b]">
              {room ? `${selectedBuilding?.name || room.building_name}${room.room_id > 0 ? ` • ID ${room.room_id}` : ''}` : newBuilding?.name || `Аудитория ID ${roomId}`}
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={isPending} className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-50" title="Закрыть">×</button>
        </div>

        <div className="flex-1 overflow-auto bg-white p-4">
          {isLoading ? <div className="py-16 text-center text-sm text-[#64748b]">Загрузка аудитории…</div> : null}

          {!isLoading && form && room ? (
            <div className="space-y-4">
              <div className={`${oneCPanelClassName} rounded-sm p-3`}>
                <div className="mb-4 grid gap-4 md:grid-cols-2">
                  <div>
                    <label htmlFor="room-editor-campus" className={labelClassName}>Кампус</label>
                    <select id="room-editor-campus" value={selectedCampusName} onChange={(event) => updateCampus(event.target.value)} className={inputClassName}>
                      {campusOptions.map((campusName) => <option key={campusName} value={campusName}>{campusName}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="room-editor-building" className={labelClassName}>Здание</label>
                    <select id="room-editor-building" value={form.buildingId} onChange={(event) => updateField('buildingId', event.target.value)} className={inputClassName}>
                      {visibleBuildingOptions.map((building) => (
                        <option key={building.id} value={building.id}>{building.name}{building.shortName && building.shortName !== building.name ? ` (${building.shortName})` : ''}</option>
                      ))}
                    </select>
                  </div>
                </div>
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

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="room-editor-area" className={labelClassName}>Площадь, м²</label>
                  <input id="room-editor-area" type="number" min="0" step="0.01" value={form.area} onChange={(event) => updateField('area', event.target.value)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="room-editor-floor" className={labelClassName}>Этаж</label>
                  <input id="room-editor-floor" type="number" step="1" value={form.floor} onChange={(event) => updateField('floor', event.target.value)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="room-editor-capacity" className={labelClassName}>Вместимость</label>
                  <input id="room-editor-capacity" type="number" min="0" step="1" value={form.capacity} onChange={(event) => updateField('capacity', event.target.value)} className={inputClassName} />
                </div>
              </div>

              <div>
                <label htmlFor="room-editor-capacity-type" className={labelClassName}>Тип мест</label>
                <select id="room-editor-capacity-type" value={form.capacityTypeId} onChange={(event) => updateField('capacityTypeId', event.target.value)} className={inputClassName}>
                  <option value="">Выберите тип мест</option>
                  {room.capacityTypeOptions.map((type) => (
                    <option key={type.id} value={type.id}>{type.name}{type.nameShort ? ` (${type.nameShort})` : ''}</option>
                  ))}
                </select>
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
          <button type="button" onClick={handleSubmit} disabled={!form || isLoading || isPending} className="h-9 rounded-sm border border-[#b58a00] bg-[#f0c419] px-5 text-sm font-semibold text-[#2b2410] hover:bg-[#e5b914] disabled:cursor-not-allowed disabled:opacity-50">{isPending ? 'Сохранение…' : roomId == null ? 'Добавить' : 'Сохранить'}</button>
        </div>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  )
}
