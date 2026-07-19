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

      WITH latest_status AS (
        SELECT s.FK_Entrant, s.FK_Status_Type,
          ROW_NUMBER() OVER (PARTITION BY s.FK_Entrant ORDER BY s.Status_Date DESC, s.PrK_Status DESC) AS rn
        FROM dbo.Status s
        WHERE s.NFirm = @nfirm
      )
      SELECT TOP (20)
        esp.FK_Sub_Plan AS subplan_id,
        sp.Sub_Plan_Name AS subplan_name,
        COUNT(DISTINCT esp.FK_Entrant) AS eligible_individual_students
      FROM dbo.Entrant_Subplan esp
      JOIN latest_status ls ON ls.FK_Entrant = esp.FK_Entrant AND ls.rn = 1 AND ls.FK_Status_Type IN (1,2,3,4,5,9)
      JOIN dbo.Sub_Plan sp ON sp.PrK_Sub_Plan = esp.FK_Sub_Plan AND sp.NFirm = esp.NFirm
      WHERE esp.NFirm = @nfirm
      GROUP BY esp.FK_Sub_Plan, sp.Sub_Plan_Name
      ORDER BY eligible_individual_students DESC, subplan_id;

      SELECT TOP (20)
        a.id,
        a.[Name],
        a.AudienceType,
        a.timetable_id,
        COUNT(DISTINCT am.student_id) AS member_count,
        COUNT(DISTINCT xsa.series_id) AS usage_count
      FROM msu_sched.dbo.Audience a
      LEFT JOIN msu_sched.dbo.AudienceMember am ON am.audience_id = a.id
      LEFT JOIN msu_sched.dbo.x_Series_Audience xsa ON xsa.audience_id = a.id
      WHERE a.faculty_id = @nfirm
      GROUP BY a.id, a.[Name], a.AudienceType, a.timetable_id
      ORDER BY usage_count DESC, member_count DESC, a.id;
    `)

    console.log(JSON.stringify({
      nfirm,
      timetables: result.recordsets[0],
      totals: result.recordsets[1],
      byType: result.recordsets[2],
      sourceGroups: result.recordsets[3],
      individualStudentsBySubplan: result.recordsets[4],
      registrySamples: result.recordsets[5]
    }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
