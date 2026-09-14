import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { authorizeSectionAccess, AuthorizationError } from '@/lib/auth/authorization'

async function AuthorizedSettingsContent({ children }: Readonly<{ children: React.ReactNode }>) {
  try {
    await authorizeSectionAccess('section.settings.view')
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/schedule')
    throw error
  }

  return children
}

export default function SettingsLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#64748b]">Проверка доступа...</div>}>
      <AuthorizedSettingsContent>{children}</AuthorizedSettingsContent>
    </Suspense>
  )
}
