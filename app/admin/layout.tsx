import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { authorize, AuthorizationError } from '@/lib/auth/authorization'

async function AuthorizedAdminContent({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  try {
    await authorize({ permission: 'users.manage' })
  } catch (error) {
    if (error instanceof AuthorizationError) {
      redirect('/schedule')
    }
    throw error
  }

  return children
}

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Проверка доступа...</div>}>
      <AuthorizedAdminContent>{children}</AuthorizedAdminContent>
    </Suspense>
  )
}
