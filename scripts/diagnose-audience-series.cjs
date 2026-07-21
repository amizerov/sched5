const { loadEnvConfig } = require('@next/env')
const sql = require('mssql')

loadEnvConfig(process.cwd())

async function main() {
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: true },
  }).connect()

  try {
    const result = await pool.request()
      .input('audience_id', sql.Int, 142)
      .query(`
        SELECT * FROM msu_sched.dbo.Audience WHERE id = @audience_id;
        SELECT * FROM msu_sched.dbo.AudiencePlan WHERE audience_id = @audience_id ORDER BY nfirm, plan_id;
        SELECT * FROM msu_sched.dbo.AudienceSubplan WHERE audience_id = @audience_id ORDER BY nfirm, subplan_id;
        SELECT * FROM msu_sched.dbo.AudienceGroup WHERE audience_id = @audience_id ORDER BY nfirm, group_id;
        SELECT * FROM msu_sched.dbo.x_Series_PlanLoad WHERE audience_id = @audience_id ORDER BY series_id, sub_plan_id;
        SELECT s.*
        FROM msu_sched.dbo.Series AS s
        WHERE EXISTS (
          SELECT 1 FROM msu_sched.dbo.x_Series_PlanLoad AS link
          WHERE link.series_id = s.id AND link.audience_id = @audience_id
        )
        ORDER BY s.id;
      `)

    const labels = ['audience', 'plans', 'subplans', 'groups', 'planLoads', 'series']
    result.recordsets.forEach((rows, index) => {
      console.log(`\n=== ${labels[index]} ===`)
      console.log(JSON.stringify(rows, null, 2))
    })
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
