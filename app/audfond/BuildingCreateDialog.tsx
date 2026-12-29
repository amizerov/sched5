'use client'

import { useId, useRef, useState, useTransition } from 'react'
import {
  oneCFooterClassName,
  oneCHeaderClassName,
  oneCPrimaryButtonClassName,
  oneCSecondaryButtonClassName,
  oneCWindowClassName,
  ResizeHandles,
  useWindowChrome
} from '@/components/modals/windowChrome'
import { createAudfondBuilding } from './buildingActions'

const fieldClassName = 'h-10 w-full rounded-md border border-[#aeb8c4] bg-white px-3 text-sm text-[#020817] outline-none focus:border-[#3b82b6] focus:ring-2 focus:ring-[#3b82b6]/25'
const labelClassName = 'grid min-w-0 gap-1 text-sm font-medium text-[#334155]'

export default function BuildingCreateDialog({ campuses, onClose, onCreated }: {
  campuses: Array<{ id: number; name: string }>
  onClose: () => void
  onCreated: (buildingId: number) => void
}) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const { windowStyle, handleHeaderMouseDown, handleResizeMouseDown } = useWindowChrome({
    defaultState: { x: 16, y: 16, width: 580, height: 440 },
    fitContentRef: dialogRef,
    minWidth: 520,
    minHeight: 360,
    storageKey: 'audfondBuildingCreateDialog'
  })

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setError('')
    startTransition(async () => {
      try {
        const result = await createAudfondBuilding(data)
        if (result.success) onCreated(result.buildingId)
        else setError(result.message)
      } catch {
        setError('Не удалось создать корпус. Повторите попытку.')
      }
    })
  }

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/30" onClick={isPending ? undefined : onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${oneCWindowClassName} z-10 flex min-h-0 flex-col overflow-hidden`}
        style={windowStyle}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !isPending) {
            event.stopPropagation()
            onClose()
          }
        }}
      >
        <div className={`${oneCHeaderClassName} flex shrink-0 items-center justify-between gap-3 px-5 py-3`} onMouseDown={handleHeaderMouseDown}>
          <h2 id={titleId} className="text-lg font-semibold">Добавить корпус</h2>
          <button type="button" aria-label="Закрыть" onClick={onClose} disabled={isPending}
            onMouseDown={(event) => event.stopPropagation()}
            className="h-8 w-8 rounded-md text-xl text-[#475569] hover:bg-[#e2e8f0] disabled:opacity-50">×</button>
        </div>
        <form onSubmit={submit} className="flex min-h-0 flex-auto flex-col">
          <div className="overflow-auto px-5 py-4">
            <fieldset disabled={isPending} className="grid gap-3">
              <label className={labelClassName}>
                Кампус
                <select name="campusId" defaultValue={campuses.length === 1 ? campuses[0].id : ''} required className={fieldClassName} autoFocus>
                  <option value="" disabled>Выберите кампус</option>
                  {campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name}</option>)}
                </select>
              </label>
              <label className={labelClassName}>
                Название
                <input name="name" required maxLength={150} className={fieldClassName} />
              </label>
              <label className={labelClassName}>
                Краткое название
                <input name="shortName" required maxLength={30} className={fieldClassName} />
              </label>
              <label className={labelClassName}>
                Адрес
                <input name="address" required maxLength={255} className={fieldClassName} />
              </label>
              <label className={labelClassName}>
                Описание
                <textarea name="description" rows={2} maxLength={255} className={`${fieldClassName} h-auto py-2`} />
              </label>
            </fieldset>
            {campuses.length === 0 && <p className="mt-3 text-sm text-[#475569]">В справочнике нет доступных кампусов.</p>}
            {error && <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          </div>
          <div className={`${oneCFooterClassName} flex shrink-0 justify-end gap-2 px-5 py-3`}>
            <button type="button" disabled={isPending} onClick={onClose} className={oneCSecondaryButtonClassName}>Отмена</button>
            <button type="submit" disabled={isPending || campuses.length === 0} className={oneCPrimaryButtonClassName}>
              {isPending ? 'Сохранение…' : 'Создать корпус'}
            </button>
          </div>
        </form>
        <ResizeHandles onResizeMouseDown={handleResizeMouseDown} />
      </div>
    </div>
  )
}
