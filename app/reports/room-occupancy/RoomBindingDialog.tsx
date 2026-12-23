'use client'

import { useRef, useMemo, useState } from 'react'
import { Link2, Plus, X } from 'lucide-react'

import RoomEditorDialog from '@/app/audfond/RoomEditorDialog'
import type { RoomEditorData } from '@/app/audfond/roomActions'
import Alert from '@/components/Alert'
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
  saveRoomOccupancyRoomBinding,
  type RoomOccupancyBuilding,
  type RoomOccupancyRoom,
  type RoomOccupancyRoomBindingActionResult
} from './actions'

type Props = {
  loadPoolId: number
  sourceRoomText: string
  affectedCount: number
  buildings: RoomOccupancyBuilding[]
  rooms: RoomOccupancyRoom[]
  onClose: () => void
  onRoomCreated: (room: RoomOccupancyRoom) => void
  onSaved: (result: Extract<RoomOccupancyRoomBindingActionResult, { success: true }>) => void
  onError: (message: string) => void
}

function normalized(value: string): string {
  return value.trim().toLocaleLowerCase('ru-RU')
}

export default function RoomBindingDialog({ loadPoolId, sourceRoomText, affectedCount, buildings, rooms, onClose, onRoomCreated, onSaved, onError }: Props) {
  const initialWindowState = useMemo(() => ({ x: 430, y: 130, width: 620, height: 470 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 520,
    minHeight: 420,
    storageKey: 'roomOccupancyRoomBindingDialog'
  })
  const buildingsById = useMemo(() => new Map(buildings.map((building) => [building.id, building])), [buildings])
  const suggestedRoom = useMemo(() => {
    const firstToken = normalized(sourceRoomText).split(/\s+/)[0]
    const candidates = rooms.filter((room) => {
      const building = buildingsById.get(room.buildingId)
      const buildingTokens = [building?.shortName, building?.name].filter(Boolean).map((value) => normalized(String(value)))
      return normalized(room.name) === firstToken && buildingTokens.some((token) => normalized(sourceRoomText).includes(token))
    })
    return candidates.length === 1 ? candidates[0] : null
  }, [buildingsById, rooms, sourceRoomText])
  const suggestedBuilding = suggestedRoom ? buildingsById.get(suggestedRoom.buildingId) : null
  const [campusName, setCampusName] = useState(suggestedBuilding?.campusName ?? '')
  const [buildingId, setBuildingId] = useState(suggestedBuilding?.id ?? 0)
  const [roomId, setRoomId] = useState(suggestedRoom?.id ?? 0)
  const [isCreatingRoom, setIsCreatingRoom] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [conflictMessage, setConflictMessage] = useState('')

  const campuses = useMemo(() => [...new Set(buildings.map((building) => building.campusName.trim() || 'Не определён'))].sort((left, right) => left.localeCompare(right, 'ru')), [buildings])
  const availableBuildings = useMemo(() => buildings.filter((building) => (building.campusName.trim() || 'Не определён') === campusName), [buildings, campusName])
  const availableRooms = useMemo(() => rooms.filter((room) => room.buildingId === buildingId).sort((left, right) => left.name.localeCompare(right.name, 'ru', { numeric: true })), [buildingId, rooms])
  const selectedRoom = rooms.find((room) => room.id === roomId) ?? null
  const selectedBuilding = buildingsById.get(buildingId) ?? null

  const handleRoomCreated = (room: RoomEditorData) => {
    const createdRoom: RoomOccupancyRoom = {
      id: room.room_id,
      buildingId: room.building_id,
      name: String(room.room_number ?? '').trim() || String(room.room_name ?? '').trim() || `#${room.room_id}`,
      capacity: room.capacity ?? null,
      capacityTypes: room.capacity_type_id == null ? [] : [{
        typeId: room.capacity_type_id,
        typeName: room.capacityTypeOptions.find((type) => type.id === room.capacity_type_id)?.name || `Тип #${room.capacity_type_id}`,
        typeShortName: room.capacityTypeOptions.find((type) => type.id === room.capacity_type_id)?.nameShort || '',
        seats: room.capacity ?? null,
        isPrimary: true
      }]
    }
    const building = buildingsById.get(createdRoom.buildingId)
    if (building) setCampusName(building.campusName.trim() || 'Не определён')
    setBuildingId(createdRoom.buildingId)
    setRoomId(createdRoom.id)
    onRoomCreated(createdRoom)
    setIsCreatingRoom(false)
  }

  const submit = async (confirmConflict = false) => {
    if (!roomId) {
      onError('Выберите аудиторию из аудиторного фонда.')
      return
    }
    setIsSaving(true)
    const result = await saveRoomOccupancyRoomBinding({ loadPoolId, sourceRoomText, roomId, confirmConflict })
    setIsSaving(false)
    if (result.success) {
      setConflictMessage('')
      onSaved(result)
      return
    }
    if (result.conflict) {
      setConflictMessage(result.message)
      return
    }
    onError(result.message)
  }

  const selectClass = 'h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100'

  return <div className="fixed inset-0 z-[70]" role="presentation">
    <div className="absolute inset-0 bg-slate-950/20" onMouseDown={onClose} />
    <div role="dialog" aria-modal="true" aria-labelledby="room-binding-title" className={`${oneCWindowClassName} absolute flex flex-col overflow-hidden`} ref={dialogRef} style={windowStyle}>
      <header className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between gap-4`} onMouseDown={handleHeaderMouseDown}>
        <div>
          <h2 id="room-binding-title" className="flex items-center gap-2 text-base font-bold text-slate-900"><Link2 size={17} />Сопоставление аудитории</h2>
          <p className="mt-0.5 text-xs text-slate-500">Исходное обозначение: {sourceRoomText}</p>
        </div>
        <button type="button" className="rounded-md p-1.5 text-slate-500 hover:bg-white/70" onClick={onClose} aria-label="Закрыть" data-no-window-drag><X size={18} /></button>
      </header>

      <div className="min-h-0 flex-1 overflow-auto p-5">
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-950">
          Будет создано постоянное правило «{sourceRoomText} → выбранная аудитория». В текущем пуле оно затронет занятий: <strong>{affectedCount}</strong>.
        </div>
        <div className="mt-5 grid gap-4">
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Кампус
            <select className={selectClass} value={campusName} onChange={(event) => { setCampusName(event.target.value); setBuildingId(0); setRoomId(0) }}>
              <option value="">Выберите кампус</option>
              {campuses.map((campus) => <option key={campus} value={campus}>{campus}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Здание
            <select className={selectClass} disabled={!campusName} value={buildingId || ''} onChange={(event) => { setBuildingId(Number(event.target.value)); setRoomId(0) }}>
              <option value="">Выберите здание</option>
              {availableBuildings.map((building) => <option key={building.id} value={building.id}>{building.name}{building.shortName && building.shortName !== building.name ? ` (${building.shortName})` : ''}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-wide text-slate-600">Аудитория
            <select className={selectClass} disabled={!buildingId} value={roomId || ''} onChange={(event) => setRoomId(Number(event.target.value))}>
              <option value="">Выберите аудиторию</option>
              {availableRooms.map((room) => <option key={room.id} value={room.id}>{room.name} · ID {room.id}{room.capacity == null ? '' : ` · ${room.capacity} мест`}</option>)}
            </select>
          </label>
        </div>
        {selectedRoom ? <p className="mt-4 text-sm text-slate-600">Будут записаны ID <strong>{selectedRoom.id}</strong>, здание и {selectedRoom.capacity == null ? 'неизвестная вместимость' : `вместимость ${selectedRoom.capacity}`}.</p> : null}
      </div>

      <footer className={`${oneCFooterClassName} flex shrink-0 items-center justify-between gap-3 px-5 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} disabled={isSaving || !selectedBuilding} onClick={() => setIsCreatingRoom(true)} title={selectedBuilding ? `Создать аудиторию в здании «${selectedBuilding.name}»` : 'Сначала выберите здание'}><Plus size={16} />Создать аудиторию</button>
        <div className="flex items-center gap-2">
          <button type="button" className={oneCSecondaryButtonClassName} disabled={isSaving} onClick={onClose}>Отмена</button>
          <button type="button" className={oneCPrimaryButtonClassName} disabled={isSaving || !roomId} onClick={() => void submit()}>{isSaving ? 'Сохранение…' : 'Связать'}</button>
        </div>
      </footer>
      <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
    </div>
    <Alert
      isOpen={Boolean(conflictMessage)}
      title="Обнаружены пересечения"
      message={conflictMessage}
      confirmText="Всё равно связать"
      isPending={isSaving}
      onConfirm={() => void submit(true)}
      onCancel={() => setConflictMessage('')}
    />
    <RoomEditorDialog
      roomId={null}
      newBuilding={isCreatingRoom && selectedBuilding ? { id: selectedBuilding.id, name: selectedBuilding.name } : null}
      layerClassName="z-[80]"
      onClose={() => setIsCreatingRoom(false)}
      onSaved={handleRoomCreated}
    />
  </div>
}
