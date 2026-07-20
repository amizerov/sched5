const { loadEnvConfig } = require('@next/env')
const sql = require('mssql')

loadEnvConfig(process.cwd())

async function main() {
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    connectionTimeout: 30000,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  const result = await pool.request().query(`
    SELECT
      a.id, a.[Name] AS name, a.[AudienceType] AS type, a.is_active,
      a.faculty_id, a.timetable_id, a.subject_id, a.num_term, a.year_enter,
      a.updated_at,
      (SELECT COUNT(DISTINCT m.student_id) FROM dbo.AudienceMember m WHERE m.audience_id = a.id) AS member_count,
      (SELECT COUNT(*) FROM dbo.AudienceGroup g WHERE g.audience_id = a.id) AS group_link_count,
      (SELECT COUNT(*) FROM dbo.AudiencePlan p WHERE p.audience_id = a.id) AS plan_link_count,
      (SELECT COUNT(*) FROM dbo.AudienceSubplan sp WHERE sp.audience_id = a.id) AS subplan_link_count,
      (SELECT COUNT(*) FROM dbo.x_Series_Audience sa WHERE sa.audience_id = a.id) AS series_link_count
    FROM dbo.Audience a
    WHERE a.[Name] COLLATE Cyrillic_General_CI_AI LIKE N'ОсПп3-%'
       OR a.[Name] COLLATE Cyrillic_General_CI_AI IN (N'ОсПп3-1', N'ОсПп3-2')
       OR a.id BETWEEN 130 AND 145
    ORDER BY a.id

    SELECT sp.audience_id, a.[Name] AS audience_name, sp.nfirm, sp.subplan_id,
           sourceSubplan.Sub_Plan_Num AS subplan_number,
           sourceSubplan.Name_Sub_Plan AS subplan_name
    FROM dbo.AudienceSubplan AS sp
    JOIN dbo.Audience AS a ON a.id = sp.audience_id
    LEFT JOIN NewStud.dbo.Sub_Plan AS sourceSubplan
      ON sourceSubplan.NFirm = sp.nfirm
     AND sourceSubplan.PrK_Sub_Plan = sp.subplan_id
    WHERE a.[Name] COLLATE Cyrillic_General_CI_AI LIKE N'ОсПп3-%'
       OR a.id BETWEEN 130 AND 145
    ORDER BY sp.audience_id, sp.subplan_id

    SELECT g.audience_id, a.[Name] AS audience_name, g.nfirm, g.group_id,
           sourceGroup.Name_Group AS group_name,
           sourceGroup.FK_Sub_Plan AS source_subplan_id
    FROM dbo.AudienceGroup AS g
    JOIN dbo.Audience AS a ON a.id = g.audience_id
    LEFT JOIN NewStud.dbo.Group_Stud AS sourceGroup
      ON sourceGroup.NFirm = g.nfirm
     AND sourceGroup.PrK_Group_Stud = g.group_id
    WHERE a.[Name] COLLATE Cyrillic_General_CI_AI LIKE N'ОсПп3-%'
       OR a.id BETWEEN 130 AND 145
    ORDER BY g.audience_id, g.group_id
  `)

  console.log(JSON.stringify({
    audiences: result.recordsets[0],
    subplans: result.recordsets[1],
    groups: result.recordsets[2]
  }, null, 2))
  await pool.close()
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
