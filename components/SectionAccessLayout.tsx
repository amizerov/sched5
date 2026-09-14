import { Suspense, type ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { AuthorizationError, authorizeSectionAccess } from '@/lib/auth/authorization'
import type { SectionPermissionCode } from '@/lib/auth/authorization-core'

async function AuthorizedSection({
  children,
  permissions
}: {
  children: ReactNode
  permissions: SectionPermissionCode[]
}) {
  try {
    await authorizeSectionAccess(permissions)
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/')
    throw error
  }
  return children
}

export default function SectionAccessLayout({
  children,
  permissions
}: {
  children: ReactNode
  permissions: SectionPermissionCode[]
}) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-[#64748b]">Проверка доступа к разделу...</div>}>
      <AuthorizedSection permissions={permissions}>{children}</AuthorizedSection>
    </Suspense>
  )
}
