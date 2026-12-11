import { loadWorkingTimetableCoverage } from '@/app/schedule/timetable/actions'
import { AuthorizationError, authorizeSectionAccess } from '@/lib/auth/authorization'

const headers = { 'Cache-Control': 'private, no-store' }

export async function GET(request: Request) {
  const timetableId = Number(new URL(request.url).searchParams.get('timetableId'))
  if (!Number.isInteger(timetableId) || timetableId <= 0 || timetableId > 2147483647) {
    return Response.json(null, { status: 400, headers })
  }

  try {
    await authorizeSectionAccess('section.schedule.view')
    const coverage = await loadWorkingTimetableCoverage(timetableId)
    return Response.json(coverage, { headers })
  } catch (error) {
    if (error instanceof AuthorizationError) {
      if (error.code === 'UNAUTHENTICATED') return Response.json(null, { status: 401, headers })
      if (error.code === 'FORBIDDEN') return Response.json(null, { status: 403, headers })
    }
    console.error('Failed to calculate working timetable coverage', { timetableId, error })
    return Response.json(null, { status: 500, headers })
  }
}
