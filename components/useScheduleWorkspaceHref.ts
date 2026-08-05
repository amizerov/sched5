'use client'

import { useEffect, useState } from 'react'
import {
  DEFAULT_SCHEDULE_WORKSPACE_HREF,
  isScheduleWorkspaceHref,
  loadScheduleWorkspaceHref,
  SCHEDULE_WORKSPACE_CHANGED_EVENT
} from '@/lib/schedule-workspace'

export function useScheduleWorkspaceHref(): string {
  const [href, setHref] = useState(DEFAULT_SCHEDULE_WORKSPACE_HREF)

  useEffect(() => {
    setHref(loadScheduleWorkspaceHref())

    const handleChange = (event: Event) => {
      const nextHref = event instanceof CustomEvent ? event.detail : null
      setHref(isScheduleWorkspaceHref(nextHref) ? nextHref : loadScheduleWorkspaceHref())
    }
    window.addEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleChange)
    window.addEventListener('storage', handleChange)
    return () => {
      window.removeEventListener(SCHEDULE_WORKSPACE_CHANGED_EVENT, handleChange)
      window.removeEventListener('storage', handleChange)
    }
  }, [])

  return href
}
