import { getDbPool } from '../lib/db'
import { resolveSeriesTimeScope } from '../lib/education-level-server'

async function main() {
  const pool = await getDbPool()
  try {
    const result = await pool.request().query('SELECT id FROM msu_sched.dbo.Series ORDER BY id')
    const seriesIds = (result.recordset ?? []).map((row: any) => Number(row.id)).filter(Number.isFinite)
    const resolutions = new Array<Awaited<ReturnType<typeof resolveSeriesTimeScope>>>(seriesIds.length)
    let cursor = 0
    const workers = Array.from({ length: Math.min(4, seriesIds.length) }, async () => {
      while (cursor < seriesIds.length) {
        const index = cursor++
        resolutions[index] = await resolveSeriesTimeScope(seriesIds[index])
      }
    })
    await Promise.all(workers)

    const statusCounts: Record<string, number> = { resolved: 0, unresolved: 0, ambiguous: 0 }
    const failureReasonCounts: Record<string, number> = {}
    const warningCounts: Record<string, number> = {}
    const diagnostics: Array<{ seriesId: number; reason: string }> = []
    resolutions.forEach((resolution, index) => {
      statusCounts[resolution.status] += 1
      if (resolution.status !== 'resolved') {
        failureReasonCounts[resolution.reason] = (failureReasonCounts[resolution.reason] ?? 0) + 1
        diagnostics.push({ seriesId: seriesIds[index], reason: resolution.reason })
      }
      for (const warning of resolution.warnings) {
        warningCounts[warning] = (warningCounts[warning] ?? 0) + 1
        if (resolution.status === 'resolved') diagnostics.push({ seriesId: seriesIds[index], reason: warning })
      }
    })

    process.stdout.write(`${JSON.stringify({ total: seriesIds.length, statusCounts, failureReasonCounts, warningCounts, diagnostics }, null, 2)}\n`)
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
