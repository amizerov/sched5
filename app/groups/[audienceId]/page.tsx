import { Suspense } from 'react'

import AudienceManager from '@/app/schedule/audiences/components/AudienceManager'

async function GroupAudienceEditorContent({ params }: { params: Promise<{ audienceId: string }> }) {
  const { audienceId } = await params
  const id = Number(audienceId)
  return <AudienceManager initialAudienceId={Number.isFinite(id) && id > 0 ? id : null} />
}

export default function GroupAudienceEditorPage(props: { params: Promise<{ audienceId: string }> }) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#667a96]">Загрузка состава...</div>}>
      <GroupAudienceEditorContent {...props} />
    </Suspense>
  )
}
