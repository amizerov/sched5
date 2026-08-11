import AppShell from '@/components/AppShell'
import SearchClient from './SearchClient'
import { getSemanticSearchHealth } from './actions'

export const dynamic = 'force-dynamic'

export default async function SemanticSearchPage() {
  const initialHealth = await getSemanticSearchHealth()

  return (
    <AppShell width="wide">
      <SearchClient initialHealth={initialHealth} />
    </AppShell>
  )
}
