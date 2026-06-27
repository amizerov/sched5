'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AppHeader from '@/components/AppHeader'
import { saveAudienceAction } from '../actions'

export default function NewAudiencePage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [expectedCount, setExpectedCount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async () => {
    const facultyId = Number.parseInt(localStorage.getItem('selectedFacultyId') ?? '', 10)
    if (!Number.isFinite(facultyId) || facultyId <= 0) return setError('Сначала выберите факультет')
    setSaving(true)
    setError('')
    try {
      await saveAudienceAction({ name, type: 'virtual', facultyId, note, expectedCount: expectedCount ? Number(expectedCount) : null })
      router.replace('/schedule/audiences')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Не удалось создать состав')
    } finally {
      setSaving(false)
    }
  }

  return <div className="flex min-h-screen flex-col bg-white text-[#020817]"><AppHeader /><main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-8"><h1 className="text-2xl font-bold">Новый состав</h1>{error ? <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div> : null}<section className="mt-6 max-w-2xl rounded-lg border border-[#dbe4ee] bg-white p-5 shadow-sm"><div className="space-y-4"><label className="block text-sm text-[#334155]">Название<input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-md border border-[#cbd5e1] px-3 py-2" /></label><div><div className="text-sm text-[#334155]">Тип состава</div><div className="mt-1 rounded-md border border-[#dbe4ee] bg-[#f8fafc] px-3 py-2 text-sm">Произвольный состав</div><p className="mt-1 text-xs text-[#64748b]">Ручной или временный состав с ожидаемой численностью.</p></div><label className="block text-sm text-[#334155]">Ожидаемая численность<input type="number" min="0" value={expectedCount} onChange={(event) => setExpectedCount(event.target.value)} placeholder="Например, 200" className="mt-1 w-full rounded-md border border-[#cbd5e1] px-3 py-2" /></label><label className="block text-sm text-[#334155]">Описание<textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} className="mt-1 w-full rounded-md border border-[#cbd5e1] px-3 py-2" /></label><button type="button" onClick={save} disabled={saving} className="rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2f6f9f] disabled:opacity-50">{saving ? 'Сохранение…' : 'Создать состав'}</button></div></section></main><footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs text-[#64748b]">© 2025 НИВЦ МГУ имени М.В.Ломоносова</footer></div>
}
