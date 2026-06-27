'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import AppHeader from '@/components/AppHeader'
import { listAudienceSummariesAction } from '../actions'
import type { AudienceSummary, AudienceType } from '@/lib/audienceTypes'

const types: Array<{ value: AudienceType | 'all'; label: string }> = [
  { value: 'all', label: 'Все типы' },
  { value: 'group', label: 'Академическая группа' },
  { value: 'subgroup', label: 'Подгруппа' },
  { value: 'stream', label: 'Поток' },
  { value: 'virtual', label: 'Произвольный состав' }
]

export default function AudienceManager() {
  const [facultyId, setFacultyId] = useState(0)
  const [items, setItems] = useState<AudienceSummary[]>([])
  const [type, setType] = useState<AudienceType | 'all'>('all')

  useEffect(() => {
    const saved = Number.parseInt(localStorage.getItem('selectedFacultyId') ?? '', 10)
    if (Number.isFinite(saved) && saved > 0) setFacultyId(saved)
  }, [])

  useEffect(() => {
    if (!facultyId) return
    listAudienceSummariesAction({ facultyId, type }).then(setItems).catch(() => setItems([]))
  }, [facultyId, type])

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#020817]">
      <AppHeader />
      <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div><h1 className="text-2xl font-bold">Составы слушателей</h1></div>
          <Link href="/schedule/audiences/new" className="rounded-md bg-[#3b7fb3] px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-[#2f6f9f]">Новый состав</Link>
        </div>
        <section className="overflow-hidden rounded-lg border border-[#dbe4ee] bg-white shadow-sm">
          <div className="border-b border-[#e2e8f0] bg-[#f8fafc] p-4"><select value={type} onChange={(event) => setType(event.target.value as AudienceType | 'all')} className="rounded-md border border-[#cbd5e1] bg-white px-3 py-2 text-sm">{types.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div>
          <div className="divide-y divide-[#e2e8f0]">{items.map((item) => <div key={item.id} className="px-5 py-4"><div className="font-semibold">{item.name}</div><div className="mt-1 text-sm text-[#64748b]">{types.find((option) => option.value === item.type)?.label} · {item.actualMemberCount && item.actualMemberCount > 0 ? `${item.actualMemberCount} чел.` : `≈ ${item.expectedCount ?? 0} чел.`}</div></div>)}{items.length === 0 ? <div className="p-8 text-center text-sm text-[#64748b]">Составы пока не созданы</div> : null}</div>
        </section>
      </main>
      <footer className="mx-auto w-full max-w-[1120px] px-4 py-6 text-center text-xs text-[#64748b]">© 2025 НИВЦ МГУ имени М.В.Ломоносова</footer>
    </div>
  )
}
