import { notFound, redirect } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { getTimetableById } from '../../actions'
import PlanFlowsClient from './PlanFlowsClient'

function positiveInt(value: unknown): number | null {
  const numeric = Number(value)
  return Number.isFinite(numeric) && numeric > 0 ? Math.trunc(numeric) : null
}

export default async function PlanFlowsPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const route = await params
  const query = await searchParams
  const timetableId = positiveInt(route.id)
  if (!timetableId) notFound()

  // Remove legacy query parameters from old links. The selected plan and course
  // now live in SeriesContext/sessionStorage, as on the other schedule screens.
  if (Object.keys(query).length > 0) {
    redirect(`/schedule/timetable/${timetableId}/flows`)
  }

  const timetable = await getTimetableById(timetableId)
  if (!timetable || !timetable.nFirm) notFound()
  if (!timetable.isWorking) redirect('/schedule/timetable')

  return (
    <AppShell
      pageClassName="h-dvh overflow-hidden"
      mainClassName="h-full min-h-0 overflow-y-auto"
    >
      <PlanFlowsClient timetableId={timetableId} />
    </AppShell>
  )
}
