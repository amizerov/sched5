'use client'

import { useMemo, useState, useTransition } from 'react'
import { Clock3, Plus, Trash2 } from 'lucide-react'
import Alert from '@/components/Alert'
import type { BellSchemeRecord, BellSchemeSlot } from '@/lib/bell-schemes'
import { deleteBellSchemeAction, saveBellSchemeAction } from './actions'

type Props = {
  initialSchemes: BellSchemeRecord[]
  paraNumbers: Array<{ id: number; number: number }>
}

type Draft = {
  id: number | null
  name: string
  description: string
  slots: BellSchemeSlot[]
}

const DEFAULT_TIMES = [
  ['08:30', '10:00'], ['10:15', '11:45'], ['12:00', '13:30'],
  ['14:15', '15:45'], ['16:00', '17:30'], ['17:45', '19:15']
]

function draftFromScheme(scheme: BellSchemeRecord): Draft {
  return {
    id: scheme.id,
    name: scheme.name,
    description: scheme.description,
    slots: scheme.timeSlots.map((slot) => ({ ...slot }))
  }
}

export default function BellSchemesClient({ initialSchemes, paraNumbers }: Props) {
  const [schemes, setSchemes] = useState(initialSchemes)
  const [draft, setDraft] = useState<Draft>(() => initialSchemes[0]
    ? draftFromScheme(initialSchemes[0])
    : createDraft(paraNumbers))
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [isDeleteAlertOpen, setIsDeleteAlertOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const selectedScheme = useMemo(() => schemes.find((scheme) => scheme.id === draft.id) ?? null, [draft.id, schemes])
  const inUse = Boolean(selectedScheme && (selectedScheme.seriesCount > 0 || selectedScheme.slotCount > 0))

  function createDraft(items: Array<{ id: number; number: number }>): Draft {
    return {
      id: null,
      name: '',
      description: '',
      slots: items.map((item, index) => ({
        paraNumId: item.id,
        number: item.number,
        startTime: DEFAULT_TIMES[index]?.[0] ?? '08:30',
        endTime: DEFAULT_TIMES[index]?.[1] ?? '10:00'
      }))
    }
  }

  function selectScheme(scheme: BellSchemeRecord) {
    setDraft(draftFromScheme(scheme))
    setMessage(null)
  }

  function updateSlot(paraNumId: number, field: 'startTime' | 'endTime', value: string) {
    setDraft((current) => ({
      ...current,
      slots: current.slots.map((slot) => slot.paraNumId === paraNumId ? { ...slot, [field]: value } : slot)
    }))
  }

  function save() {
    startTransition(async () => {
      const result = await saveBellSchemeAction(draft)
      setMessage({ ok: result.success, text: result.message })
      if (!result.success) return
      setSchemes(result.schemes)
      const saved = result.schemes.find((scheme) => scheme.id === result.savedId)
      if (saved) setDraft(draftFromScheme(saved))
    })
  }

  function remove() {
    if (draft.id == null) return
    startTransition(async () => {
      const result = await deleteBellSchemeAction(draft.id!)
      setMessage({ ok: result.success, text: result.message })
      if (!result.success) return
      setIsDeleteAlertOpen(false)
      setSchemes(result.schemes)
      setDraft(result.schemes[0] ? draftFromScheme(result.schemes[0]) : createDraft(paraNumbers))
    })
  }

  return (
    <section>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#3b7fb3]">Настройки</p>
          <h1 className="mt-0.5 text-2xl font-bold text-[#020817]">Схемы звонков</h1>
          <p className="mt-1 text-sm text-[#64748b]">Настройте интервалы пар, доступные в редакторе серии занятий.</p>
        </div>
        <button type="button" onClick={() => { setDraft(createDraft(paraNumbers)); setMessage(null) }} className="inline-flex h-10 items-center gap-2 rounded-md bg-[#3b7fb3] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d]">
          <Plus size={17} aria-hidden="true" /> Новая схема
        </button>
      </div>

      <div className="grid min-h-[560px] grid-cols-[280px_minmax(0,1fr)] gap-4 max-lg:grid-cols-1">
        <aside className="rounded-lg border border-[#dbe3ec] bg-white p-2 shadow-sm" aria-label="Список схем звонков">
          {schemes.length === 0 ? <p className="p-3 text-sm text-[#64748b]">Схем пока нет.</p> : schemes.map((scheme) => (
            <button key={scheme.id} type="button" onClick={() => selectScheme(scheme)} className={`mb-1 flex w-full items-start gap-3 rounded-md px-3 py-3 text-left transition-colors ${draft.id === scheme.id ? 'bg-[#eaf3fa] text-[#0b5d91]' : 'text-[#1e293b] hover:bg-[#f8fafc]'}`}>
              <Clock3 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{scheme.name}</span>
                <span className="mt-0.5 block text-xs text-[#64748b]">{scheme.timeSlots.length} пар{scheme.seriesCount > 0 ? ` · серий: ${scheme.seriesCount}` : ''}</span>
              </span>
            </button>
          ))}
        </aside>

        <div className="rounded-lg border border-[#dbe3ec] bg-white p-5 shadow-sm">
          <div className="grid grid-cols-[minmax(240px,1fr)_minmax(280px,1.4fr)] gap-4 max-md:grid-cols-1">
            <label className="text-sm font-semibold text-[#0b2b50]">Название
              <input value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} maxLength={255} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] px-3 font-normal text-[#020817] focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/20" placeholder="Например, сокращённая схема" />
            </label>
            <label className="text-sm font-semibold text-[#0b2b50]">Описание
              <input value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className="mt-1 block h-10 w-full rounded-md border border-[#cbd5e1] px-3 font-normal text-[#020817] focus:border-[#3b82b6] focus:outline-none focus:ring-2 focus:ring-[#3b82b6]/20" placeholder="Необязательное пояснение" />
            </label>
          </div>

          <div className="mt-6 max-w-[720px]">
            <div className="grid grid-cols-[100px_1fr_24px_1fr] items-center gap-3 border-b border-[#e2e8f0] px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-[#64748b]">
              <span>Пара</span><span>Начало</span><span /><span>Окончание</span>
            </div>
            {draft.slots.map((slot) => (
              <div key={slot.paraNumId} className="grid grid-cols-[100px_1fr_24px_1fr] items-center gap-3 border-b border-[#eef2f6] px-3 py-3">
                <span className="font-semibold text-[#0b2b50]">{slot.number} пара</span>
                <input aria-label={`Начало ${slot.number}-й пары`} type="time" step={300} value={slot.startTime} onChange={(event) => updateSlot(slot.paraNumId, 'startTime', event.target.value)} className="h-10 rounded-md border border-[#cbd5e1] px-3 text-sm" />
                <span className="text-center text-[#64748b]">—</span>
                <input aria-label={`Окончание ${slot.number}-й пары`} type="time" step={300} value={slot.endTime} onChange={(event) => updateSlot(slot.paraNumId, 'endTime', event.target.value)} className="h-10 rounded-md border border-[#cbd5e1] px-3 text-sm" />
              </div>
            ))}
          </div>

          {message ? <p role="status" className={`mt-4 rounded-md border px-3 py-2 text-sm ${message.ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>{message.text}</p> : null}

          <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
            <div className="text-xs text-[#64748b]">{inUse ? 'Схема используется: изменение времени повлияет на новые размещения, но не перепишет существующие занятия.' : ''}</div>
            <div className="flex shrink-0 gap-2">
              {draft.id != null && draft.id !== 1 ? <button type="button" disabled={isPending || inUse} onClick={() => setIsDeleteAlertOpen(true)} title={inUse ? 'Схема используется в сериях' : undefined} className="inline-flex h-10 items-center gap-2 rounded-md border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 size={16} aria-hidden="true" />Удалить</button> : null}
              <button type="button" disabled={isPending} onClick={save} className="h-10 rounded-md bg-[#3b7fb3] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#326f9d] disabled:cursor-wait disabled:opacity-60">{isPending ? 'Сохранение…' : 'Сохранить'}</button>
            </div>
          </div>
        </div>
      </div>
      <Alert
        isOpen={isDeleteAlertOpen}
        title="Удалить схему звонков?"
        message={`Схема «${draft.name}» будет удалена без возможности восстановления.`}
        type="danger"
        confirmText="Удалить"
        isPending={isPending}
        onConfirm={remove}
        onCancel={() => setIsDeleteAlertOpen(false)}
      />
    </section>
  )
}
