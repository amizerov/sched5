import { getFaculties } from '@/app/groups/actions'
import { getSessionFromCookies } from '@/lib/auth/session'
import { getCurrentActorRoleSummary } from '@/lib/auth/authorization'
import HomeClient from './HomeClient'

export default async function Home() {
  const [session, faculties, roleSummary] = await Promise.all([
    getSessionFromCookies(),
    getFaculties(),
    getCurrentActorRoleSummary()
  ])

  return (
    <HomeClient
      faculties={faculties}
      user={{
        login: session?.login ?? '',
        nfirm: session?.facultyId ?? session?.nfirm ?? 0,
        unionName: session?.displayName ?? session?.unionName ?? null,
        canSelectAnyFaculty: roleSummary.canSelectAnyFaculty
      }}
    />
  )
}
