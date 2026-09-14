import { Suspense } from 'react'
import { getFaculties } from '@/app/groups/actions'
import { getSessionFromCookies } from '@/lib/auth/session'
import { getCurrentActorRoleSummary, getCurrentSectionPermissions } from '@/lib/auth/authorization'
import HomeClient from './HomeClient'

async function HomeContent() {
  const [session, faculties, roleSummary, sectionPermissions] = await Promise.all([
    getSessionFromCookies(),
    getFaculties(),
    getCurrentActorRoleSummary(),
    getCurrentSectionPermissions()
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
      sectionPermissions={sectionPermissions}
    />
  )
}

function HomeFallback() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#fbfaf7]">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#dbeafe] border-b-[#3b7fb3]" />
    </div>
  )
}

export default function Home() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeContent />
    </Suspense>
  )
}
