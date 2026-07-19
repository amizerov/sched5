const fs = require('fs')
const sql = require('mssql')

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const separator = line.indexOf('=')
  if (separator <= 0 || line.trimStart().startsWith('#')) continue
  const key = line.slice(0, separator).trim()
  let value = line.slice(separator + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
  process.env[key] = value
}

const apply = process.argv.includes('--apply')

async function main() {
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    connectionTimeout: 30000,
    requestTimeout: 120000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    const transaction = pool.transaction()
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
    try {
      const result = await transaction.request().query(`
        SET NOCOUNT ON;

        ;WITH AudienceSeries AS
        (
          SELECT DISTINCT xsa.audience_id, xsa.series_id
          FROM dbo.x_Series_Audience AS xsa
          UNION
          SELECT DISTINCT link.audience_id, link.series_id
          FROM dbo.x_Series_PlanLoad AS link
          WHERE link.audience_id IS NOT NULL
        )
        SELECT
          link.audience_id,
          seriesRow.timetable_id,
          COUNT(DISTINCT link.series_id) AS series_count
        INTO #UsageByTimetable
        FROM AudienceSeries AS link
        INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = link.series_id
        INNER JOIN dbo.Audience AS audience ON audience.id = link.audience_id
        WHERE audience.timetable_id IS NULL
          AND seriesRow.timetable_id IS NOT NULL
        GROUP BY link.audience_id, seriesRow.timetable_id;

        ;WITH Resolution AS
        (
          SELECT
            audience.id AS audience_id,
            audience.[Name] AS audience_name,
            audience.faculty_id,
            audience.educplan_id,
            audience.subplan_id,
            audience.source_system,
            COUNT(DISTINCT usageRow.timetable_id) AS timetable_count,
            MIN(usageRow.timetable_id) AS resolved_timetable_id,
            SUM(usageRow.series_count) AS series_count
          FROM dbo.Audience AS audience WITH (UPDLOCK, HOLDLOCK)
          INNER JOIN #UsageByTimetable AS usageRow ON usageRow.audience_id = audience.id
          WHERE audience.timetable_id IS NULL
          GROUP BY
            audience.id, audience.[Name], audience.faculty_id,
            audience.educplan_id, audience.subplan_id, audience.source_system
        )
        SELECT
          resolution.*,
          timetableRow.[Name] AS timetable_name
        INTO #Resolution
        FROM Resolution AS resolution
        LEFT JOIN dbo.Timetable AS timetableRow ON timetableRow.id = resolution.resolved_timetable_id;

        SELECT *
        FROM #Resolution
        ORDER BY audience_name, audience_id;

        SELECT
          usageRow.audience_id,
          audience.[Name] AS audience_name,
          usageRow.timetable_id,
          timetableRow.[Name] AS timetable_name,
          usageRow.series_count
        FROM #UsageByTimetable AS usageRow
        INNER JOIN dbo.Audience AS audience ON audience.id = usageRow.audience_id
        LEFT JOIN dbo.Timetable AS timetableRow ON timetableRow.id = usageRow.timetable_id
        ORDER BY usageRow.audience_id, usageRow.timetable_id;

        ${apply ? `
        UPDATE audience
        SET timetable_id = resolution.resolved_timetable_id,
            scope_type = CASE
              WHEN audience.scope_type IS NULL OR audience.scope_type IN (N'plan', N'subplan') THEN N'timetable'
              ELSE audience.scope_type
            END,
            updated_at = SYSUTCDATETIME()
        FROM dbo.Audience AS audience
        INNER JOIN #Resolution AS resolution ON resolution.audience_id = audience.id
        WHERE audience.timetable_id IS NULL;

        SELECT @@ROWCOUNT AS updated_count;
        ` : `SELECT CAST(0 AS INT) AS updated_count;`}
      `)

      const [resolutions, usage, updateRows] = result.recordsets
      if (apply) await transaction.commit()
      else await transaction.rollback()

      const verification = await pool.request().query(`
        SELECT audience.id, audience.[Name], audience.timetable_id
        FROM dbo.Audience AS audience
        WHERE audience.id IN (80, 81, 82, 90, 91, 92)
        ORDER BY audience.id;

        ;WITH AudienceSeries AS
        (
          SELECT DISTINCT xsa.audience_id, xsa.series_id
          FROM dbo.x_Series_Audience AS xsa
          UNION
          SELECT DISTINCT link.audience_id, link.series_id
          FROM dbo.x_Series_PlanLoad AS link
          WHERE link.audience_id IS NOT NULL
        )
        SELECT COUNT(DISTINCT audience.id) AS remaining_used_without_timetable
        FROM dbo.Audience AS audience
        INNER JOIN AudienceSeries AS link ON link.audience_id = audience.id
        INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = link.series_id
        WHERE audience.timetable_id IS NULL
          AND seriesRow.timetable_id IS NOT NULL;
      `)

      console.log(JSON.stringify({
        mode: apply ? 'applied' : 'dry-run',
        unboundUsedAudiences: resolutions,
        usageByTimetable: usage,
        unambiguousCount: resolutions.filter((row) => Number(row.timetable_count) === 1).length,
        ambiguousCount: resolutions.filter((row) => Number(row.timetable_count) !== 1).length,
        updatedCount: Number(updateRows?.[0]?.updated_count) || 0,
        verification: {
          screenshotAudiences: verification.recordsets[0],
          remainingUsedWithoutTimetable: Number(verification.recordsets[1]?.[0]?.remaining_used_without_timetable) || 0
        }
      }, null, 2))
    } catch (error) {
      try { await transaction.rollback() } catch {}
      throw error
    }
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
