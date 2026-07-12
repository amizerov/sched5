import AudienceManager from '@/app/schedule/audiences/components/AudienceManager'

export default async function GroupAudienceEditorPage({ params }: { params: Promise<{ audienceId: string }> }) {
  const { audienceId } = await params
  const id = Number(audienceId)
  return <AudienceManager initialAudienceId={Number.isFinite(id) && id > 0 ? id : null} />
}
