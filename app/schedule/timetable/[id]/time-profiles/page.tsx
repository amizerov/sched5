import { notFound } from 'next/navigation'
import AppShell from '@/components/AppShell'
import { getTimetableById } from '@/app/schedule/timetable/actions'
import { getTimeProfileOptions, getTimeProfiles } from './actions'
import TimeProfilesClient from './TimeProfilesClient'

function parseId(value: string): number | null {
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export default async function TimeProfilesPage({ params }: { params: Promise<{ id: string }> }) {
  const routeParams = await params
  const timetableId = parseId(routeParams.id)
  if (!timetableId) notFound()
  const timetable = await getTimetableById(timetableId)
  if (!timetable) notFound()

  const [profiles, options] = await Promise.all([
    getTimeProfiles(timetableId),
    getTimeProfileOptions(timetableId)
  ])

  return (
    <AppShell width="wide" mainClassName="px-4 py-5">
      <TimeProfilesClient
        timetable={{
          id: timetable.id,
          name: timetable.name,
          academicYear: timetable.academicYear,
          semesterName: timetable.semestr === 1 ? 'Осенний семестр' : 'Весенний семестр'
        }}
        initialProfiles={profiles}
        options={options}
      />
    </AppShell>
  )
}

