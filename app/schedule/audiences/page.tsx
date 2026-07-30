import { redirect } from 'next/navigation'

type AudiencesPageProps = {
  searchParams?: Promise<{
    audienceId?: string | string[]
  }>
}

export default async function AudiencesPage({ searchParams }: AudiencesPageProps) {
  const params = searchParams ? await searchParams : {}
  const rawAudienceId = Array.isArray(params.audienceId) ? params.audienceId[0] : params.audienceId
  const audienceId = Number(rawAudienceId)

  if (Number.isFinite(audienceId) && audienceId > 0) {
    redirect(`/groups/${audienceId}`)
  }

  redirect('/groups')
}
