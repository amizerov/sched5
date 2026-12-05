import { Suspense } from 'react'
import AppShell from '@/components/AppShell'
import { fetchBellSchemeFaculties, fetchBellSchemes, fetchParaNumbers } from '@/lib/bell-schemes'
import { authorizeBellSchemeManagement } from './actions'
import BellSchemesClient from './BellSchemesClient'

async function BellSchemesContent() {
  const access = await authorizeBellSchemeManagement()
  const userFacultetId = access.userFacultetId
  const [schemes, paraNumbers, faculties] = await Promise.all([
    fetchBellSchemes(true, userFacultetId),
    fetchParaNumbers(),
    fetchBellSchemeFaculties()
  ])

  return <BellSchemesClient initialSchemes={schemes} paraNumbers={paraNumbers} faculties={faculties} userFacultetId={userFacultetId} />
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
