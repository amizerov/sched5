'use client'

import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react'

import {
  deleteRoomEquipmentData,
  getNewRoomEditorData,
  getRoomEditorData,
  saveRoomEditorData,
  saveRoomEquipmentData,
  type RoomEditorData,
  type RoomEquipmentItem,
  type RoomEquipmentOption,
  type RoomEquipmentStatusOption,
  type RoomFacultyOption,
  type SaveRoomInput
} from './roomActions'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPanelClassName,
  oneCPrimaryButtonClassName,
  oneCSecondaryButtonClassName,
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
  twoFloors: boolean
  facultyId: string
  rectorateManaged: boolean
  accessFacultyIds: number[]
  comment: string
  capacityTypeId: string
  capacity: string
}

const inputClassName = 'h-10 w-full rounded-sm border border-[#aeb8c4] bg-white px-3 text-sm text-[#111827] outline-none transition-colors focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9] disabled:text-[#64748b]'
const readOnlyInputClassName = 'h-10 w-full cursor-not-allowed rounded-sm border border-[#b8c0ca] bg-[#e5e7eb] px-3 text-sm text-[#64748b] outline-none'
const labelClassName = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-[#475569]'

function formatFacultyOption(faculty: RoomFacultyOption) {
  const abbreviation = faculty.abbreviation ? ` (${faculty.abbreviation})` : ''
  return `${faculty.id} — ${faculty.name}${abbreviation}`
}

type EquipmentDraft = {
  id: number | null
  equipmentId: string
  quantity: string
  equipmentStatusId: string
  comment: string
}

function RoomEquipmentDialog({ roomId, items, equipmentOptions, statusOptions, roomLabel, onItemsChange, onClose }: {
  roomId: number | null
  items: RoomEquipmentItem[]
  equipmentOptions: RoomEquipmentOption[]
  statusOptions: RoomEquipmentStatusOption[]
  roomLabel: string
  onItemsChange: (items: RoomEquipmentItem[]) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<EquipmentDraft | null>(null)
  const [deleteCandidate, setDeleteCandidate] = useState<RoomEquipmentItem | null>(null)
  const [message, setMessage] = useState('')
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isPending) return
      if (draft) setDraft(null)
      else if (deleteCandidate) setDeleteCandidate(null)
      else onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [deleteCandidate, draft, isPending, onClose])

  const openCreate = () => {
    setMessage('')
    setDraft({
      id: null,
      equipmentId: equipmentOptions[0] ? String(equipmentOptions[0].id) : '',
      quantity: '1',
      equipmentStatusId: statusOptions[0] ? String(statusOptions[0].id) : '',
      comment: ''
    })
  }

  const openEdit = (item: RoomEquipmentItem) => {
    setMessage('')
    setDraft({
      id: item.id,
      equipmentId: String(item.equipmentId),
      quantity: String(item.quantity),
      equipmentStatusId: String(item.equipmentStatusId),
      comment: item.comment
    })
  }

  const saveDraft = () => {
    if (!draft || isPending) return
    const equipmentId = Number(draft.equipmentId)
    const equipmentStatusId = Number(draft.equipmentStatusId)
    const quantity = Number(draft.quantity)

    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > 100000) {
      setMessage('Количество должно быть целым числом от 1 до 100000.')
      return
    }
    if (items.some((item) => item.equipmentId === equipmentId && item.id !== draft.id)) {
      setMessage('Это оборудование уже добавлено. Измените существующую строку.')
      return
    }

    if (roomId == null || roomId <= 0) {
      const equipment = equipmentOptions.find((option) => option.id === equipmentId)
      const status = statusOptions.find((option) => option.id === equipmentStatusId)
      if (!equipment || !status) {
        setMessage('Выберите оборудование и его статус.')
        return
      }
      const localItem: RoomEquipmentItem = {
        id: draft.id ?? items.reduce((minimum, item) => Math.min(minimum, item.id), 0) - 1,
        equipmentId,
        equipmentStatusId,
        name: equipment.name,
        typeName: equipment.typeName,
        quantity,
        statusName: status.name,
        comment: draft.comment.trim()
      }
      onItemsChange(draft.id == null
        ? [...items, localItem]
        : items.map((item) => item.id === draft.id ? localItem : item))
      setMessage('Оборудование добавлено в создаваемую аудиторию.')
      setDraft(null)
      return
    }

    startTransition(async () => {
      const result = await saveRoomEquipmentData({
        roomId,
        pivotId: draft.id,
        equipmentId,
        quantity,
        equipmentStatusId,
        comment: draft.comment
      })
      setMessage(result.message)
      if (!result.success) return
      onItemsChange(result.equipment)
      setDraft(null)
    })
  }

  const deleteEquipment = () => {
    if (!deleteCandidate || isPending) return
    if (roomId == null || roomId <= 0) {
      onItemsChange(items.filter((item) => item.id !== deleteCandidate.id))
      setMessage('Оборудование удалено из создаваемой аудитории.')
      setDeleteCandidate(null)
      return
    }
    startTransition(async () => {
      const result = await deleteRoomEquipmentData(roomId, deleteCandidate.id)
      setMessage(result.message)
      if (!result.success) return
      onItemsChange(result.equipment)
      setDeleteCandidate(null)
    })
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/35 p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isPending) onClose()
    }}>
      <section role="dialog" aria-modal="true" aria-labelledby="room-equipment-title" className="w-full max-w-3xl overflow-hidden rounded-md border border-[#aeb8c4] bg-white shadow-2xl">
        <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4 px-4 py-3`}>
          <div className="min-w-0">
            <h3 id="room-equipment-title" className="text-lg font-semibold text-[#111827]">Оборудование аудитории</h3>
            <p className="mt-0.5 truncate text-xs text-[#64748b]">{roomLabel}</p>
          </div>
          <button type="button" onClick={onClose} disabled={isPending} className="flex h-7 w-7 cursor-pointer items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] hover:text-[#111827] disabled:cursor-not-allowed disabled:opacity-50" title="Закрыть">×</button>
        </div>

        <div className="max-h-[60vh] overflow-auto p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#64748b]">Позиций: {items.length}</span>
            <button type="button" onClick={openCreate} disabled={isPending || !equipmentOptions.length || !statusOptions.length} className={oneCPrimaryButtonClassName}>Добавить</button>
          </div>

          {message ? <div className="mb-3 rounded-sm border border-[#d7dee8] bg-[#f8fafc] px-3 py-2 text-sm text-[#475569]" role="status">{message}</div> : null}

          {items.length ? (
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-[#f1f3f5] text-xs uppercase tracking-wide text-[#475569]">
                <tr>
                  <th className="border-b border-[#cbd2da] px-3 py-2">Оборудование</th>
                  <th className="border-b border-[#cbd2da] px-3 py-2">Тип</th>
                  <th className="border-b border-[#cbd2da] px-3 py-2 text-center">Кол-во</th>
                  <th className="border-b border-[#cbd2da] px-3 py-2">Состояние</th>
                  <th className="border-b border-[#cbd2da] px-3 py-2">Комментарий</th>
                  <th className="border-b border-[#cbd2da] px-3 py-2 text-right">Действия</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="odd:bg-white even:bg-[#fafafa]">
                    <td className="border-b border-[#e2e6eb] px-3 py-2 font-semibold text-[#111827]">{item.name || `Оборудование ID ${item.equipmentId}`}</td>
                    <td className="border-b border-[#e2e6eb] px-3 py-2 text-[#475569]">{item.typeName || 'Не указан'}</td>
                    <td className="border-b border-[#e2e6eb] px-3 py-2 text-center tabular-nums text-[#111827]">{item.quantity}</td>
                    <td className="border-b border-[#e2e6eb] px-3 py-2 text-[#475569]">{item.statusName || 'Не указано'}</td>
                    <td className="border-b border-[#e2e6eb] px-3 py-2 text-[#475569]">{item.comment || '—'}</td>
                    <td className="border-b border-[#e2e6eb] px-3 py-2">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => openEdit(item)} disabled={isPending} className="font-semibold text-[#0b5f9e] hover:underline disabled:opacity-50">Изменить</button>
                        <button type="button" onClick={() => { setMessage(''); setDeleteCandidate(item) }} disabled={isPending} className="font-semibold text-red-700 hover:underline disabled:opacity-50">Удалить</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="rounded-sm border border-dashed border-[#cbd2da] bg-[#f8fafc] px-4 py-10 text-center text-sm text-[#64748b]">
              Для этой аудитории оборудование не указано.
            </div>
          )}
        </div>

        <div className={`${oneCFooterClassName} flex justify-end px-4 py-3`}>
          <button type="button" onClick={onClose} disabled={isPending} className={oneCSecondaryButtonClassName}>Закрыть</button>
        </div>
      </section>

      {draft ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/35 p-4" onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isPending) setDraft(null)
        }}>
          <section role="dialog" aria-modal="true" aria-labelledby="equipment-editor-title" className="w-full max-w-xl overflow-hidden rounded-md border border-[#aeb8c4] bg-white shadow-2xl">
            <div className={`${oneCHeaderClassName} flex items-center justify-between gap-4 px-4 py-3`}>
              <h4 id="equipment-editor-title" className="text-lg font-semibold text-[#111827]">{draft.id == null ? 'Добавление оборудования' : 'Изменение оборудования'}</h4>
              <button type="button" onClick={() => setDraft(null)} disabled={isPending} className="flex h-7 w-7 items-center justify-center text-xl font-bold text-[#475569] hover:bg-[#ece7cf] disabled:opacity-50" title="Закрыть">×</button>
            </div>

            <div className="space-y-4 p-4">
              {message ? <div className="rounded-sm border border-[#d7dee8] bg-[#f8fafc] px-3 py-2 text-sm text-[#475569]" role="status">{message}</div> : null}
              <div>
                <label htmlFor="equipment-editor-equipment" className={labelClassName}>Оборудование</label>
                <select id="equipment-editor-equipment" value={draft.equipmentId} disabled={isPending} onChange={(event) => setDraft((current) => current ? { ...current, equipmentId: event.target.value } : current)} className={inputClassName} autoFocus>
                  {equipmentOptions.map((option) => <option key={option.id} value={option.id}>{option.name}{option.typeName ? ` — ${option.typeName}` : ''}</option>)}
                </select>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="equipment-editor-quantity" className={labelClassName}>Количество</label>
                  <input id="equipment-editor-quantity" type="number" min="1" max="100000" step="1" value={draft.quantity} disabled={isPending} onChange={(event) => setDraft((current) => current ? { ...current, quantity: event.target.value } : current)} className={inputClassName} />
                </div>
                <div>
                  <label htmlFor="equipment-editor-status" className={labelClassName}>Статус</label>
                  <select id="equipment-editor-status" value={draft.equipmentStatusId} disabled={isPending} onChange={(event) => setDraft((current) => current ? { ...current, equipmentStatusId: event.target.value } : current)} className={inputClassName}>
                    {statusOptions.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="equipment-editor-comment" className={labelClassName}>Комментарий</label>
                <textarea id="equipment-editor-comment" value={draft.comment} maxLength={255} disabled={isPending} onChange={(event) => setDraft((current) => current ? { ...current, comment: event.target.value } : current)} className="min-h-24 w-full resize-y rounded-sm border border-[#aeb8c4] bg-white px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b] disabled:bg-[#f1f5f9]" />
              </div>
            </div>

            <div className={`${oneCFooterClassName} flex justify-end gap-2 px-4 py-3`}>
              <button type="button" onClick={() => setDraft(null)} disabled={isPending} className={oneCSecondaryButtonClassName}>Отмена</button>
              <button type="button" onClick={saveDraft} disabled={isPending || !draft.equipmentId || !draft.equipmentStatusId || !draft.quantity} className={oneCPrimaryButtonClassName}>{isPending ? 'Сохранение…' : draft.id == null ? 'Добавить' : 'Сохранить'}</button>
            </div>
          </section>
        </div>
      ) : null}

      {deleteCandidate ? (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/35 p-4">
          <section role="alertdialog" aria-modal="true" aria-labelledby="equipment-delete-title" className="w-full max-w-md overflow-hidden rounded-md border border-[#aeb8c4] bg-white shadow-2xl">
            <div className={`${oneCHeaderClassName} px-4 py-3`}><h4 id="equipment-delete-title" className="text-lg font-semibold text-[#111827]">Удаление оборудования</h4></div>
            <p className="px-4 py-5 text-sm text-[#334155]">Удалить «{deleteCandidate.name}» из аудитории?</p>
            {message ? <div className="mx-4 mb-4 rounded-sm border border-[#d7dee8] bg-[#f8fafc] px-3 py-2 text-sm text-[#475569]" role="status">{message}</div> : null}
            <div className={`${oneCFooterClassName} flex justify-end gap-2 px-4 py-3`}>
              <button type="button" onClick={() => setDeleteCandidate(null)} disabled={isPending} className={oneCSecondaryButtonClassName}>Отмена</button>
              <button type="button" onClick={deleteEquipment} disabled={isPending} className="h-10 rounded-sm border border-red-800 bg-red-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-800 disabled:opacity-50">{isPending ? 'Удаление…' : 'Удалить'}</button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  )
}

function toForm(room: RoomEditorData): RoomEditorForm {
  const currentBuilding = room.buildings?.find((building) => building.id === room.building_id)
  return {
    campusName: currentBuilding?.campusName.trim() || 'Не определён',
    buildingId: String(room.building_id),
    roomNumber: room.room_number || '',
    roomName: room.room_name || '',
    area: room.area == null ? '' : String(room.area),
    floor: room.floor_min == null ? (room.floor_max == null ? '' : String(room.floor_max)) : String(room.floor_min),
    twoFloors: room.floor_min != null && room.floor_max === room.floor_min + 1,
    facultyId: room.msu_faculty_id == null ? '' : String(room.msu_faculty_id),
    rectorateManaged: room.rectorateManaged,
    accessFacultyIds: room.accessFaculties.map((faculty) => faculty.id),
    comment: room.comment || '',
    capacityTypeId: room.capacity_type_id == null ? '' : String(room.capacity_type_id),
    capacity: room.capacity == null ? '' : String(room.capacity)
  }
}

function optionalNumber(value: string): number | null {
  const normalized = value.trim()
  return normalized ? Number(normalized.replace(',', '.')) : null
}

function RoomDescriptionDialog({ value, onApply, onClose }: {
  value: string
  onApply: (value: string) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState(value)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    textareaRef.current?.focus()
  }, [])

  const close = () => {
    dialogRef.current?.close()
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`${oneCWindowClassName} m-auto max-h-[90dvh] w-[90vw] max-w-md overflow-auto p-0 backdrop:bg-slate-900/20`}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <h2 id={titleId} className={`${oneCHeaderClassName} text-base font-semibold text-[#111827]`}>Описание аудитории</h2>
      <div className="p-4">
        <textarea
          ref={textareaRef}
          aria-labelledby={titleId}
          value={draft}
          maxLength={255}
          rows={4}
          onChange={(event) => setDraft(event.target.value)}
          className="block w-full resize-y rounded-sm border border-[#aeb8c4] px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#d8a600] focus:ring-1 focus:ring-[#f3d36b]"
        />
      </div>
      <div className={`${oneCFooterClassName} flex justify-end gap-2 px-4 py-3`}>
        <button type="button" className={oneCSecondaryButtonClassName} onClick={close}>Отмена</button>
        <button type="button" className={oneCPrimaryButtonClassName} onClick={() => {
          onApply(draft)
          close()
        }}>Применить</button>
      </div>
    </dialog>
  )
}

export default function RoomEditorDialog({ roomId, newBuilding = null, layerClassName = 'z-50', onClose, onSaved }: RoomEditorDialogProps) {
  const initialWindowState = useMemo(() => ({ x: 410, y: 110, width: 600, height: 544 }), [])
  const dialogRef = useRef<HTMLDivElement>(null)
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    fitContentRef: dialogRef,
    defaultState: initialWindowState,
    minWidth: 600,
    minHeight: 544,
    storageKey: 'audfond.roomEditorDialog.v2'
  })
  const [room, setRoom] = useState<RoomEditorData | null>(null)
  const [form, setForm] = useState<RoomEditorForm | null>(null)
  const [message, setMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isEquipmentOpen, setIsEquipmentOpen] = useState(false)
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (roomId == null && newBuilding == null) return
    let cancelled = false
    setIsLoading(true)
    setRoom(null)
    setForm(null)
    setMessage('')
    setIsEquipmentOpen(false)
    setIsDescriptionOpen(false)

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
      if (event.key !== 'Escape' || isPending) return
      if (!isEquipmentOpen && !isDescriptionOpen) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isDescriptionOpen, isEquipmentOpen, isPending, newBuilding?.id, onClose, roomId])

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
  const facultyOptions = [...(room?.faculties ?? [])].sort((left, right) => left.id - right.id)
  const facultyOptionIds = new Set(facultyOptions.map((faculty) => faculty.id))
  const savedAccessOptions = room?.accessFaculties.filter(
    (faculty) => form?.accessFacultyIds.includes(faculty.id) && !facultyOptionIds.has(faculty.id)
  ) ?? []
  const accessFacultyOptions = facultyOptions.concat(savedAccessOptions).sort((left, right) => left.id - right.id)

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
      twoFloors: form.twoFloors,
      facultyId: optionalNumber(form.facultyId),
      rectorateManaged: form.rectorateManaged,
      accessFacultyIds: form.accessFacultyIds,
      comment: form.comment,
      primaryCapacityPivotId: room.primary_capacity_pivot_id,
      capacityTypeId: optionalNumber(form.capacityTypeId),
      capacity: optionalNumber(form.capacity),
      equipment: room.room_id > 0 ? undefined : room.equipment.map((item) => ({
        equipmentId: item.equipmentId,
        quantity: item.quantity,
        equipmentStatusId: item.equipmentStatusId,
        comment: item.comment
      }))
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
      <div className={`${oneCWindowClassName} relative z-10 flex flex-col overflow-hidden select-none`} ref={dialogRef} style={windowStyle}>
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
                <div className="grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <div>
                    <label htmlFor="room-editor-number" className={labelClassName}>Номер аудитории</label>
                    <input id="room-editor-number" value={form.roomNumber} maxLength={50} onChange={(event) => updateField('roomNumber', event.target.value)} className={inputClassName} autoFocus />
                  </div>
                  <div>
                    <label htmlFor="room-editor-name" className={labelClassName}>Название</label>
                    <input id="room-editor-name" value={form.roomName} maxLength={100} onChange={(event) => updateField('roomName', event.target.value)} className={inputClassName} />
                  </div>
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setIsDescriptionOpen(true)}
                    className={`${oneCSecondaryButtonClassName} h-10 justify-self-start px-4`}
                  >
                    Описание
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="room-editor-area" className={labelClassName}>Площадь, м²</label>
                  <input id="room-editor-area" type="number" min="0" step="0.01" value={form.area} readOnly aria-readonly="true" title="Площадь доступна только для просмотра" className={readOnlyInputClassName} />
                </div>
                <div>
                  <div className="flex items-start justify-between gap-1">
                    <label htmlFor="room-editor-floor" className={labelClassName}>Этаж</label>
                    {form.twoFloors && form.floor !== '' && (
                      <output htmlFor="room-editor-floor room-editor-two-floors" className="text-xs tabular-nums text-[#475569]">
                        {Number(form.floor)}–{Number(form.floor) + 1}
                      </output>
                    )}
                  </div>
                  <div className="flex h-10 items-center gap-2">
                    <input id="room-editor-floor" type="number" min={-32768} max={form.twoFloors ? 32766 : 32767} step="1" required={form.twoFloors} value={form.floor} onChange={(event) => updateField('floor', event.target.value)} className={`${inputClassName} min-w-0 px-1.5`} />
                    <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-[#475569]">
                      <input id="room-editor-two-floors" type="checkbox" checked={form.twoFloors} onChange={(event) => updateField('twoFloors', event.target.checked)} />
                      Два этажа
                    </label>
                  </div>
                </div>
                <div>
                  <label htmlFor="room-editor-capacity" className={labelClassName}>Вместимость</label>
                  <input id="room-editor-capacity" type="number" min="0" step="1" value={form.capacity} onChange={(event) => updateField('capacity', event.target.value)} className={inputClassName} />
                </div>
              </div>

              <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <label htmlFor="room-editor-capacity-type" className={labelClassName}>Тип мест</label>
                  <select id="room-editor-capacity-type" value={form.capacityTypeId} onChange={(event) => updateField('capacityTypeId', event.target.value)} className={inputClassName}>
                    <option value="">Выберите тип мест</option>
                    {room.capacityTypeOptions.map((type) => (
                      <option key={type.id} value={type.id}>{type.name}{type.nameShort ? ` (${type.nameShort})` : ''}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEquipmentOpen(true)}
                  title={room.room_id <= 0 ? 'Добавить оборудование в создаваемую аудиторию' : 'Редактировать оборудование аудитории'}
                  aria-label={room.equipment.length ? `Оборудование: есть, позиций ${room.equipment.length}` : 'Оборудование: нет'}
                  className={`${oneCSecondaryButtonClassName} h-10 whitespace-nowrap px-4`}
                >
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${room.equipment.length ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                  <span>Оборудование</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${room.equipment.length ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                    {room.equipment.length ? `Есть · ${room.equipment.length}` : 'Нет'}
                  </span>
                </button>
              </div>

              <div>
                <label htmlFor="room-editor-faculty" className={labelClassName}>Основной факультет</label>
                <select id="room-editor-faculty" value={form.facultyId} onChange={(event) => updateField('facultyId', event.target.value)} className={inputClassName}>
                  <option value="">Не указан</option>
                  {facultyOptions.map((faculty) => (
                    <option key={faculty.id} value={faculty.id}>{formatFacultyOption(faculty)}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-[#111827]">
                <input type="checkbox" checked={form.rectorateManaged} onChange={(event) => updateField('rectorateManaged', event.target.checked)} />
                Распоряжается ректорат
              </label>
              <details className="rounded-sm border border-[#d8dee5] px-3 py-2 text-sm">
                <summary className="cursor-pointer">Факультеты с доступом ({form.accessFacultyIds.length})</summary>
                <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                  {accessFacultyOptions.map((faculty) => (
                    <label key={faculty.id} className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={form.accessFacultyIds.includes(faculty.id)}
                        onChange={(event) => updateField(
                          'accessFacultyIds',
                          event.target.checked
                            ? [...form.accessFacultyIds, faculty.id]
                            : form.accessFacultyIds.filter((id) => id !== faculty.id)
                        )}
                      />
                      {formatFacultyOption(faculty)}
                    </label>
                  ))}
                </div>
              </details>

            </div>
          ) : null}

          {message ? <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{message}</div> : null}
        </div>

        <div className={`${oneCFooterClassName} flex items-center justify-end gap-2 px-4 py-3`}>
          <button type="button" onClick={onClose} disabled={isPending} className={oneCSecondaryButtonClassName}>Отмена</button>
          <button type="button" onClick={handleSubmit} disabled={!form || isLoading || isPending} className={oneCPrimaryButtonClassName}>{isPending ? 'Сохранение…' : roomId == null ? 'Добавить' : 'Сохранить'}</button>
        </div>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
      {isDescriptionOpen && form ? (
        <RoomDescriptionDialog
          value={form.comment}
          onApply={(comment) => updateField('comment', comment)}
          onClose={() => setIsDescriptionOpen(false)}
        />
      ) : null}
      {isEquipmentOpen && room ? (
        <RoomEquipmentDialog
          roomId={room.room_id > 0 ? room.room_id : null}
          items={room.equipment}
          equipmentOptions={room.equipmentOptions}
          statusOptions={room.equipmentStatusOptions}
          roomLabel={`${selectedBuilding?.name || room.building_name} · ${form?.roomNumber || form?.roomName || 'без номера'}`}
          onItemsChange={(equipment) => setRoom((current) => current ? { ...current, equipment } : current)}
          onClose={() => setIsEquipmentOpen(false)}
        />
      ) : null}
    </div>
  )
}
