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

async function main() {
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    connectionTimeout: 30000,
    requestTimeout: 120000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    const schemaState = await pool.request().query(`
      SELECT
        has_group_links = CASE WHEN OBJECT_ID(N'msu_sched.dbo.AudienceGroup', N'U') IS NULL THEN 0 ELSE 1 END,
        has_plan_links = CASE WHEN OBJECT_ID(N'msu_sched.dbo.AudiencePlan', N'U') IS NULL THEN 0 ELSE 1 END,
        has_subplan_links = CASE WHEN OBJECT_ID(N'msu_sched.dbo.AudienceSubplan', N'U') IS NULL THEN 0 ELSE 1 END,
        has_legacy_group = CASE WHEN COL_LENGTH(N'msu_sched.dbo.Audience', N'base_group_id') IS NULL THEN 0 ELSE 1 END,
        has_legacy_plan = CASE WHEN COL_LENGTH(N'msu_sched.dbo.Audience', N'educplan_id') IS NULL THEN 0 ELSE 1 END,
        has_legacy_subplan = CASE WHEN COL_LENGTH(N'msu_sched.dbo.Audience', N'subplan_id') IS NULL THEN 0 ELSE 1 END;
    `)
    const state = schemaState.recordset[0]
    const needsMigration = !state.has_group_links || !state.has_plan_links || !state.has_subplan_links
      || state.has_legacy_group || state.has_legacy_plan || state.has_legacy_subplan
    if (needsMigration) {
      await pool.request().query(fs.readFileSync('sql/normalize_audience_relations.sql', 'utf8'))
    }
    const verification = await pool.request().query(`
      SELECT
        audience.id,
        audience.[Name],
        audience.[AudienceType],
        audience.source_system,
        audience.parent_audience_id,
        COUNT(DISTINCT groupLink.group_id) AS group_count,
        COUNT(DISTINCT planLink.plan_id) AS plan_count,
        COUNT(DISTINCT subplanLink.subplan_id) AS subplan_count
      FROM msu_sched.dbo.Audience AS audience
      LEFT JOIN msu_sched.dbo.AudienceGroup AS groupLink ON groupLink.audience_id = audience.id
      LEFT JOIN msu_sched.dbo.AudiencePlan AS planLink ON planLink.audience_id = audience.id
      LEFT JOIN msu_sched.dbo.AudienceSubplan AS subplanLink ON subplanLink.audience_id = audience.id
      WHERE audience.id BETWEEN 130 AND 135
      GROUP BY audience.id, audience.[Name], audience.[AudienceType], audience.source_system, audience.parent_audience_id
      ORDER BY audience.id;

      SELECT column_name
      FROM msu_sched.information_schema.columns
      WHERE table_schema = N'dbo' AND table_name = N'Audience'
      ORDER BY ordinal_position;

      ;WITH raw_series_usage AS
      (
        SELECT audience_id, series_id FROM msu_sched.dbo.x_Series_Audience
        UNION
        SELECT audience_id, series_id
        FROM msu_sched.dbo.x_Series_PlanLoad
        WHERE audience_id IS NOT NULL
      ),
      series_usage AS
      (
        SELECT COALESCE(a.parent_audience_id, usage.audience_id) AS audience_id, usage.series_id
        FROM raw_series_usage AS usage
        INNER JOIN msu_sched.dbo.Audience AS a ON a.id = usage.audience_id
      )
      SELECT
        a.id,
        a.[Name],
        a.[AudienceType],
        COUNT(DISTINCT groupLink.group_id) AS group_count,
        COUNT(DISTINCT subplanLink.subplan_id) AS subplan_count,
        COUNT(DISTINCT usage.series_id) AS series_count
      FROM msu_sched.dbo.Audience AS a
      LEFT JOIN msu_sched.dbo.AudienceGroup AS groupLink ON groupLink.audience_id = a.id
      LEFT JOIN msu_sched.dbo.AudienceSubplan AS subplanLink ON subplanLink.audience_id = a.id
      LEFT JOIN series_usage AS usage ON usage.audience_id = a.id
      WHERE a.timetable_id = 2203
        AND a.faculty_id = 5
        AND COALESCE(a.source_system, N'') <> N'plan_load_split'
      GROUP BY a.id, a.[Name], a.[AudienceType]
      ORDER BY a.[Name], a.id;
    `)
    console.log(JSON.stringify({
      migratedAudiences: verification.recordsets[0],
      audienceColumns: verification.recordsets[1].map((row) => row.column_name),
      timetable2203Registry: verification.recordsets[2]
    }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
