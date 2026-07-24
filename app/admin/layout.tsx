import { redirect } from 'next/navigation'
import { authorize, AuthorizationError } from '@/lib/auth/authorization'

export default async function AdminLayout({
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
