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
SELECT
  t.id AS timetable_id,
  t.[name] AS timetable_name,
  t.academic_year,
  t.period_name,
  t.start_date,
  t.end_date,
  t.created_at,
  t.status,
  t.is_working,
  t.educplan_id,
  COUNT(DISTINCT seriesRow.id) AS series_count,
  COUNT(DISTINCT pl.id) AS plan_load_count
FROM dbo.Timetable AS t
LEFT JOIN dbo.Series AS seriesRow ON seriesRow.timetable_id = t.id
LEFT JOIN dbo.x_Series_PlanLoad AS pl ON pl.series_id = seriesRow.id
WHERE t.facultet_id = 5
GROUP BY t.id, t.[name], t.academic_year, t.period_name,
  t.start_date, t.end_date, t.created_at, t.status, t.is_working, t.educplan_id
ORDER BY t.start_date, t.id;
`

async function main() {
  const pool = await sql.connect(config)
  try {
    const result = await pool.request().query(query)
    for (const row of result.recordset) console.log(JSON.stringify(row))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
