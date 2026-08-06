import { connection } from 'next/server'
import StudentLoginClient from './StudentLoginClient'
import StudentScheduleClient from './StudentScheduleClient'
import { getMoscowDate, isIsoDate } from '@/lib/max/date'
import { getMaxStudentSession } from '@/lib/max/student-session'
import { loadMaxStudentSchedule } from '@/lib/max/student-schedule'

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function MaxStudentSchedulePage({ searchParams }: Props) {
  await connection()
  const session = await getMaxStudentSession()
  if (!session) return <StudentLoginClient development={process.env.NODE_ENV !== 'production'} />

  const params = await searchParams
  const requestedDate = typeof params.date === 'string' ? params.date : ''
  const developmentDate = process.env.NODE_ENV !== 'production' ? String(process.env.MAX_DEV_DATE ?? '') : ''
  const selectedDate = isIsoDate(requestedDate)
    ? requestedDate
    : isIsoDate(developmentDate)
      ? developmentDate
      : getMoscowDate()
  const schedule = await loadMaxStudentSchedule(session.studentId, selectedDate)

  return <StudentScheduleClient schedule={schedule} studentName={session.displayName} />
}
