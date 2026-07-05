import { getFaculties } from '@/app/groups/actions'
import { getSessionFromCookies } from '@/lib/auth/session'
import HomeClient from './HomeClient'

export default async function Home() {
  const [session, faculties] = await Promise.all([
    getSessionFromCookies(),
    getFaculties()
  ])

  return (
    <HomeClient
      faculties={faculties}
      user={{
        login: session?.login ?? '',
        nfirm: session?.nfirm ?? 0,
        unionName: session?.unionName ?? null
      }}
    />
  )
}
