import { Suspense } from 'react'
import AppShell from '@/components/AppShell'
import { authorize } from '@/lib/auth/authorization'
import { fetchBellSchemes, fetchParaNumbers } from '@/lib/bell-schemes'
import BellSchemesClient from './BellSchemesClient'

async function BellSchemesContent() {
  await authorize({ permission: 'rules.manage' })
  const [schemes, paraNumbers] = await Promise.all([
    fetchBellSchemes(true),
    fetchParaNumbers()
  ])

  return <BellSchemesClient initialSchemes={schemes} paraNumbers={paraNumbers} />
}

export default function BellSchemesPage() {
  return (
    <AppShell width="wide" mainClassName="px-4 py-5">
      <Suspense fallback={<div className="rounded-lg border border-[#dbe3ec] bg-white p-6 text-sm text-[#64748b] shadow-sm">Загрузка схем звонков...</div>}>
        <BellSchemesContent />
      </Suspense>
    </AppShell>
  )
}
