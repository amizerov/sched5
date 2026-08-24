type SnapshotRecord = Record<string, unknown>

export function enrichSeriesAuditTimeOverrides(
  snapshot: string,
  columnAvailable: boolean,
  rows: Array<{ id: number; timeOverride: boolean | null }>
): string {
  if (!columnAvailable) return snapshot

  try {
    const parsed = JSON.parse(snapshot) as SnapshotRecord
    if (!Array.isArray(parsed.template_slots)) return snapshot
    const values = new Map(rows.map((row) => [Number(row.id), row.timeOverride] as const))
    parsed.template_slots = parsed.template_slots.map((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return value
      const slot = value as SnapshotRecord
      const id = Number(slot.id)
      if (!Number.isSafeInteger(id) || !values.has(id)) return slot
      return { ...slot, time_override: values.get(id) ?? null }
    })
    return JSON.stringify(parsed)
  } catch {
    return snapshot
  }
}

export function comparableSeriesSlotSnapshots(
  before: SnapshotRecord,
  after: SnapshotRecord
): [SnapshotRecord, SnapshotRecord] {
  const beforeHasField = Object.prototype.hasOwnProperty.call(before, 'time_override')
  const afterHasField = Object.prototype.hasOwnProperty.call(after, 'time_override')
  if (beforeHasField === afterHasField) return [before, after]

  const normalizedBefore = { ...before }
  const normalizedAfter = { ...after }
  delete normalizedBefore.time_override
  delete normalizedAfter.time_override
  return [normalizedBefore, normalizedAfter]
}
