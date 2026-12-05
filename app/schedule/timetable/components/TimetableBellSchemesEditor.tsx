'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  getTimetableBellSchemeSettings,
  type TimetableBellSchemeSetting
} from '../actions'
import { canAccessBellSchemeEditor } from '../../../settings/bell-schemes/actions'

export type TimetableBellSchemeState = {
  configured: boolean
  schemeIds: number[]
  defaultSchemeId: number | null
  initialSchemeIds: number[]
  initialDefaultSchemeId: number | null
}

export default function TimetableBellSchemesEditor({ timetableId, readOnly, onChange }: {
  timetableId: number
  readOnly: boolean
  onChange?: (state: TimetableBellSchemeState) => void
}) {
  const [schemes, setSchemes] = useState<TimetableBellSchemeSetting[]>([])
  const [configured, setConfigured] = useState(true)
  const [message, setMessage] = useState('')
  const [canOpenBellSchemeEditor, setCanOpenBellSchemeEditor] = useState(false)
  const [initialState, setInitialState] = useState<{ schemeIds: number[]; defaultSchemeId: number | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    canAccessBellSchemeEditor().then((allowed) => {
      if (!cancelled) setCanOpenBellSchemeEditor(allowed)
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    let cancelled = false
    getTimetableBellSchemeSettings(timetableId).then((result) => {
      if (cancelled) return
      setConfigured(result.configured)
      setSchemes(result.schemes)
      setInitialState({
        schemeIds: result.schemes.filter((scheme) => scheme.selected).map((scheme) => scheme.id),
        defaultSchemeId: result.schemes.find((scheme) => scheme.isDefault)?.id ?? null
      })
      setMessage(result.message ?? '')
    }).catch((error) => {
      if (!cancelled) setMessage(error instanceof Error ? error.message : 'Не удалось загрузить схемы звонков.')
    })
    return () => { cancelled = true }
  }, [timetableId])

  useEffect(() => {
    if (!initialState) return
    onChange?.({
      configured,
      schemeIds: schemes.filter((scheme) => scheme.selected).map((scheme) => scheme.id),
      defaultSchemeId: schemes.find((scheme) => scheme.isDefault)?.id ?? null,
      initialSchemeIds: initialState.schemeIds,
      initialDefaultSchemeId: initialState.defaultSchemeId
    })
  }, [configured, initialState, onChange, schemes])

  const toggle = (id: number, selected: boolean) => {
    setSchemes((current) => current.map((scheme) => scheme.id === id
      ? { ...scheme, selected, isDefault: selected ? scheme.isDefault : false }
      : scheme))
  }

  return (
    <section className="mb-3 rounded-lg border border-[#dbe3ec] bg-[#f8fbfe] p-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#163a5f]">Схемы звонков</h3>
        </div>
        {canOpenBellSchemeEditor ? <Link
          href="/settings/bell-schemes"
          className="inline-flex h-8 items-center rounded-md border border-[#7aa9c9] bg-white px-3 text-xs font-semibold text-[#245f8a] hover:bg-[#eef7fc]"
        >
          Редактор схем
        </Link> : null}
      </div>
      {configured ? (
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {schemes.map((scheme) => (
            <div key={scheme.id} className="flex items-center gap-2 text-xs text-[#334155]">
              <input type="checkbox" checked={scheme.selected} disabled={readOnly} onChange={(event) => toggle(scheme.id, event.target.checked)} />
              <span>{scheme.name}</span>
              {scheme.selected ? (
                <label className="ml-1 flex items-center gap-1 text-[#64748b]" title="Схема, выбранная при первом открытии редактора">
                  <input type="radio" name={`default-bell-${timetableId}`} checked={scheme.isDefault} disabled={readOnly} onChange={() => setSchemes((current) => current.map((item) => ({ ...item, isDefault: item.id === scheme.id })))} />
                  по умолчанию
                </label>
              ) : null}
            </div>
          ))}
          {schemes.length === 0 ? <span className="text-xs text-[#64748b]">Схемы звонков не созданы.</span> : null}
        </div>
      ) : null}
      {message ? <p className="mt-2 text-xs text-[#52677c]">{message}</p> : null}
    </section>
  )
}
