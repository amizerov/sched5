import { Suspense } from 'react'

import ResetPasswordClient from './ResetPasswordClient'

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams?:
    | Record<string, string | string[] | undefined>
    | Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await Promise.resolve(searchParams)
  const tokenRaw = sp?.token
  const token = Array.isArray(tokenRaw) ? tokenRaw[0] : tokenRaw

  return <ResetPasswordClient token={typeof token === 'string' ? token : ''} />
}

export default function ResetPasswordPage(props: {
  searchParams?:
    | Record<string, string | string[] | undefined>
    | Promise<Record<string, string | string[] | undefined>>
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <ResetPasswordContent {...props} />
    </Suspense>
  )
}
