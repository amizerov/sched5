import { redirect } from 'next/navigation'
import { AuthorizationError, authorizeSectionAccess } from '@/lib/auth/authorization'
import RoomOccupancyPageClient from './RoomOccupancyPageClient'

export default async function RoomOccupancyPage() {
  try {
    await authorizeSectionAccess('section.audfond.view')
  } catch (error) {
    if (error instanceof AuthorizationError) redirect('/')
    throw error
  }
  return <RoomOccupancyPageClient />
}
