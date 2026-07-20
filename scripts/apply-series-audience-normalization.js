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
    await pool.request().query(fs.readFileSync('sql/normalize_series_audience_links.sql', 'utf8'))
    const result = await pool.request().query(`
      SELECT
        xsa.series_id,
        xsa.audience_id,
        audience.[Name] AS audience_name,
        COUNT(DISTINCT groupLink.group_id) AS group_count,
        COUNT(DISTINCT subplanLink.subplan_id) AS subplan_count,
        COUNT(DISTINCT member.student_id) AS member_count
      FROM msu_sched.dbo.x_Series_Audience AS xsa
      INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = xsa.audience_id
      LEFT JOIN msu_sched.dbo.AudienceGroup AS groupLink ON groupLink.audience_id = audience.id
      LEFT JOIN msu_sched.dbo.AudienceSubplan AS subplanLink ON subplanLink.audience_id = audience.id
      LEFT JOIN msu_sched.dbo.AudienceMember AS member ON member.audience_id = audience.id
      WHERE xsa.series_id = 1160
      GROUP BY xsa.series_id, xsa.audience_id, audience.[Name]
      ORDER BY xsa.audience_id;

      SELECT
        link.series_id,
        link.comp_term_id,
        link.sub_plan_id,
        link.audience_id,
        audience.[Name] AS audience_name
      FROM msu_sched.dbo.x_Series_PlanLoad AS link
      INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = link.audience_id
      WHERE link.series_id = 1160
      ORDER BY link.sub_plan_id, link.comp_term_id;

      SELECT COUNT(*) AS technical_audience_count
      FROM msu_sched.dbo.Audience
      WHERE source_system = N'plan_load_split';
    `)
    console.log(JSON.stringify({
      seriesAudiences: result.recordsets[0],
      planLoadLinks: result.recordsets[1],
      technicalAudienceCount: Number(result.recordsets[2]?.[0]?.technical_audience_count ?? 0)
    }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
