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
  const nfirm = Number(process.argv[2] || 5)
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    connectionTimeout: 30000,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    const result = await pool.request().input('nfirm', sql.Int, nfirm).query(`
      SELECT t.id, t.[name], t.academic_year, t.period_name, t.educplan_id, t.[status]
      FROM msu_sched.dbo.Timetable t
      JOIN msu_sched.dbo.Facultet f ON f.id = t.facultet_id
      WHERE f.NFirm = @nfirm
      ORDER BY t.id DESC;

      SELECT
        COUNT(*) AS audience_count,
        SUM(CASE WHEN a.timetable_id IS NULL THEN 1 ELSE 0 END) AS unbound_count,
        SUM(CASE WHEN a.timetable_id IS NOT NULL THEN 1 ELSE 0 END) AS bound_count
      FROM msu_sched.dbo.Audience a
      WHERE a.faculty_id = @nfirm;

      SELECT a.timetable_id, a.AudienceType, COUNT(*) AS audience_count
      FROM msu_sched.dbo.Audience a
      WHERE a.faculty_id = @nfirm
      GROUP BY a.timetable_id, a.AudienceType
      ORDER BY a.timetable_id DESC, a.AudienceType;

      SELECT TOP (20)
        pye.Year_Enter,
        pye.FK_Plan,
        COUNT(DISTINCT gs.PrK_Group_Stud) AS source_group_count
      FROM dbo.Group_Stud gs
      JOIN dbo.Plan_Year_Enter pye
        ON pye.NFirm = gs.NFirm
       AND pye.PrK_Plan_Year = gs.FK_Plan_Year
      WHERE gs.NFirm = @nfirm
      GROUP BY pye.Year_Enter, pye.FK_Plan
      ORDER BY pye.Year_Enter DESC, pye.FK_Plan;
    `)

    console.log(JSON.stringify({ nfirm, timetables: result.recordsets[0], totals: result.recordsets[1], byType: result.recordsets[2], sourceGroups: result.recordsets[3] }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
