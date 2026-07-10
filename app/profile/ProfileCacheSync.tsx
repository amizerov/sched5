'use client'

import { useEffect } from 'react'

import { saveHeaderProfileCache, type CachedHeaderProfile } from '@/lib/headerProfileCache'

export default function ProfileCacheSync({ profile }: { profile: CachedHeaderProfile }) {
  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      saveHeaderProfileCache(profile)
    }, 0)

    return () => window.clearTimeout(timeoutId)
  }, [profile])

  return null
}
