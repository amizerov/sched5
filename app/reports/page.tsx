import { redirect } from 'next/navigation'
import { AuthorizationError, authorizeSectionAccess } from '@/lib/auth/authorization'
import ReportsPageClient from './ReportsPageClient'

export default async function ReportsPage() {
  try {
    await authorizeSectionAccess('section.reports.view')
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/')
    throw error
  }
  return <ReportsPageClient />
}
