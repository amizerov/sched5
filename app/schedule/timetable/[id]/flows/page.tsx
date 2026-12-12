import { notFound, redirect } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { getTimetableById } from '../../actions'
import PlanFlowsClient from './PlanFlowsClient'
import { buildPlanFlowsHref, parsePlanFlowsSelection } from '@/lib/series-plan-navigation'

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

  const selection = parsePlanFlowsSelection(query)
  const timetable = await getTimetableById(timetableId)
  if (!timetable || !timetable.nFirm) notFound()
  if (!timetable.isWorking) redirect('/schedule/timetable')
  if (!selection) redirect(`/schedule/timetable/${timetableId}`)

  return (
    <AppShell mainClassName="pb-8">
      <PlanFlowsClient key={buildPlanFlowsHref(timetableId, selection)} timetableId={timetableId} selection={selection} />
    </AppShell>
  )
}
