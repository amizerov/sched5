import AppShell from '@/components/AppShell'
import ScheduleBoard from './components/ScheduleBoard'
import ScheduleBoardHeader from './components/ScheduleBoardHeader'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function ScheduleBoardPage({ searchParams }: Props) {
  const params = await searchParams
  const presentation = params.presentation === '1'

  if (presentation) {
    return (
      <main className="h-[100dvh] min-h-0 overflow-hidden bg-[#eef3f7]">
        <ScheduleBoard presentation />
      </main>
    )
  }

  return (
    <AppShell
      width="wide"
      headerContent={<ScheduleBoardHeader />}
      pageClassName="h-[100dvh] min-h-0 overflow-hidden"
      mainClassName="h-full min-h-0 max-w-none p-0"
      showFooter={false}
    >
      <ScheduleBoard presentation={false} />
    </AppShell>
  )
}
