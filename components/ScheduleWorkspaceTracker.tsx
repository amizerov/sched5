'use client'

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { saveScheduleWorkspaceHref } from '@/lib/schedule-workspace'

export default function ScheduleWorkspaceTracker() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = searchParams.toString()

  useEffect(() => {
    saveScheduleWorkspaceHref(`${pathname}${query ? `?${query}` : ''}`)
  }, [pathname, query])

  return null
}
