const fs = require('node:fs')
const path = require('node:path')
const sql = require('mssql')

function loadDotEnv() {
  const file = path.join(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].replace(/^"|"$/g, '')
  }
}

loadDotEnv()

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  server: process.env.DB_SERVER,
  database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
  connectionTimeout: 30000,
  requestTimeout: 120000,
  options: { encrypt: false, trustServerCertificate: true, useUTC: false }
}

const query = `
SET NOCOUNT ON;
SELECT TOP 30
  pl.id AS load_id, pl.series_id, pl.audience_id AS plan_load_audience_id,
  xa.audience_id AS series_audience_id,
  a.AudienceType, a.[Name] AS audience_name,
  ag.nfirm, ag.group_id, ag.group_owner,
  ap.child_audience_id
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id AND s.timetable_id = 2216
LEFT JOIN dbo.x_Series_Audience AS xa ON xa.series_id = s.id
LEFT JOIN dbo.Audience AS a ON a.id = COALESCE(xa.audience_id, pl.audience_id)
LEFT JOIN dbo.AudienceGroup AS ag ON ag.audience_id = a.id
LEFT JOIN dbo.AudiencePart AS ap ON ap.parent_audience_id = a.id
ORDER BY pl.id, xa.audience_id;

SELECT TOP 40
  a.id AS audience_id, a.AudienceType, a.[Name] AS audience_name,
  ap.parent_audience_id, ag.nfirm, ag.group_id, ag.group_owner
FROM dbo.AudiencePart AS ap
INNER JOIN dbo.Audience AS a ON a.id = ap.child_audience_id
LEFT JOIN dbo.AudienceGroup AS ag ON ag.audience_id = a.id
WHERE ap.parent_audience_id = 365
ORDER BY a.id;

SELECT
  COUNT(*) AS plan_load_count,
  COUNT(DISTINCT pl.series_id) AS series_count,
  COUNT(DISTINCT xa.audience_id) AS series_audience_count,
  COUNT(DISTINCT CASE WHEN ag.audience_id IS NOT NULL THEN xa.audience_id END) AS series_audience_with_group_count,
  COUNT(DISTINCT CASE WHEN ap.parent_audience_id IS NOT NULL THEN xa.audience_id END) AS series_audience_with_parts_count
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id AND s.timetable_id = 2216
LEFT JOIN dbo.x_Series_Audience AS xa ON xa.series_id = s.id
LEFT JOIN dbo.AudienceGroup AS ag ON ag.audience_id = xa.audience_id
LEFT JOIN dbo.AudiencePart AS ap ON ap.parent_audience_id = xa.audience_id;
`

async function main() {
  const pool = await sql.connect(config)
  try {
    const result = await pool.request().query(query)
    for (const [index, recordset] of result.recordsets.entries()) {
      console.log(`-- resultset ${index + 1}`)
      for (const row of recordset) console.log(JSON.stringify(row))
    }
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
