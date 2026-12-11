'use client'

import { useEffect, useLayoutEffect, useState } from 'react'
import type { WorkingTimetableCoverage } from './actions'

type CoverageSnapshot = {
  requestedAt: number
  coverage: WorkingTimetableCoverage | null
}

type SavedCoverage = CoverageSnapshot & { coverage: WorkingTimetableCoverage }

const pendingRequests = new Map<number, Promise<CoverageSnapshot>>()

function storageKey(timetableId: number) {
  return `sched5.workingTimetableCoverage.v1.${timetableId}`
}

function readSavedCoverage(timetableId: number): SavedCoverage | null {
  try {
    const raw = window.localStorage.getItem(storageKey(timetableId))
    if (!raw) return null
    const saved = JSON.parse(raw) as SavedCoverage | null
    const coverage = saved?.coverage
    if (coverage?.timetableId !== timetableId || !Number.isFinite(saved?.requestedAt)) return null
    if (!Number.isFinite(coverage.plannedStudentHours) || !Number.isFinite(coverage.coveredStudentHours)) return null
    if (coverage.coveragePercent !== null && !Number.isFinite(coverage.coveragePercent)) return null
    if (coverage.coverageReason !== null && typeof coverage.coverageReason !== 'string') return null
    return saved
  } catch {
    return null
  }
}

function refreshCoverage(timetableId: number): Promise<CoverageSnapshot> {
  const pending = pendingRequests.get(timetableId)
  if (pending) return pending

  const requestedAt = performance.timeOrigin + performance.now()
  const request = fetch(`/api/timetable-coverage?timetableId=${timetableId}`, { cache: 'no-store' }).then(async (response) => {
    if (!response.ok) throw new Error(`Timetable coverage request failed: ${response.status}`)
    const coverage: WorkingTimetableCoverage | null = await response.json()
    const saved = readSavedCoverage(timetableId)
    if (saved && saved.requestedAt > requestedAt) return saved
    if (coverage?.timetableId !== timetableId) return { requestedAt, coverage: null }
    const snapshot = { requestedAt, coverage }
    if (coverage.coverageReason !== 'coverage-load-failed') {
      try {
        window.localStorage.setItem(storageKey(timetableId), JSON.stringify(snapshot))
      } catch {
        // The fresh result is still usable when browser storage is unavailable.
      }
    }
    return snapshot
  }).finally(() => pendingRequests.delete(timetableId))
  pendingRequests.set(timetableId, request)
  return request
}

export function useWorkingTimetableCoverage(timetable: { id: number } | null) {
  const [snapshot, setSnapshot] = useState<(CoverageSnapshot & { timetableId: number })>()

  useLayoutEffect(() => {
    if (!timetable) return
    const timetableId = timetable.id
    const saved = readSavedCoverage(timetableId)
    if (saved) {
      setSnapshot((previous) => previous?.timetableId === timetableId && previous.requestedAt >= saved.requestedAt
        ? previous
        : { timetableId, ...saved })
    }
  }, [timetable])

  useEffect(() => {
    if (!timetable) return
    const timetableId = timetable.id
    let active = true
    const updateSnapshot = (next: CoverageSnapshot) => {
      if (!active) return
      setSnapshot((previous) => {
        if (previous?.timetableId === timetableId) {
          if (previous.requestedAt > next.requestedAt) return previous
          if (previous.coverage?.coveragePercent != null &&
            (next.coverage == null || next.coverage.coverageReason === 'coverage-load-failed')) return previous
        }
        return { timetableId, ...next }
      })
    }

    refreshCoverage(timetableId).then(updateSnapshot).catch((error) => {
      if (!active) return
      console.error('Failed to load working timetable coverage', error)
      updateSnapshot({ requestedAt: 0, coverage: null })
    })
    return () => { active = false }
  }, [timetable])

  return timetable == null ? null : snapshot?.timetableId === timetable.id ? snapshot.coverage : undefined
}
