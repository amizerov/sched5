import { Suspense } from 'react'

import AppShell from '@/components/AppShell'
import SearchClient from './SearchClient'
import { getSemanticSearchHealth } from './actions'

async function SemanticSearchContent() {
  const initialHealth = await getSemanticSearchHealth()

  return <SearchClient initialHealth={initialHealth} />
}

function SemanticSearchFallback() {
  return (
    <div className="flex min-h-[420px] items-center justify-center rounded-3xl border border-slate-200 bg-white">
      <div className="flex items-center gap-3 text-sm text-slate-500">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-b-sky-600" />
        Проверяем embedding-service...
      </div>
    </div>
  )
}

export default function SemanticSearchPage() {
  return (
    <AppShell width="wide">
      <Suspense fallback={<SemanticSearchFallback />}>
        <SemanticSearchContent />
      </Suspense>
    </AppShell>
  )
}
