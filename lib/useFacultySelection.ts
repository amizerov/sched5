'use client'

import { useEffect, useState } from 'react'

/** Fail closed until the server confirms that the user may change faculty. */
export function useFacultySelection(): boolean {
  const [canSelectAnyFaculty, setCanSelectAnyFaculty] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/profile', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() as Promise<{ canSelectAnyFaculty?: unknown }> : null)
      .then((data) => {
        if (!cancelled) setCanSelectAnyFaculty(data?.canSelectAnyFaculty === true)
      })
      .catch(() => {
        if (!cancelled) setCanSelectAnyFaculty(false)
      })

    return () => { cancelled = true }
  }, [])

  return canSelectAnyFaculty
}
