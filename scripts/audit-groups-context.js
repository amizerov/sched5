const fs = require('fs')
const path = require('path')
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
  const yearStudy = Number(process.argv[3] || 2024)
  const numTerm = Number(process.argv[4] || 5)
  const formEduc = Number(process.argv[5] || 1)
  const educLevel = Number(process.argv[6] || 1)
  const course = Math.floor((numTerm - 1) / 2) + 1
  const yearEnter = yearStudy - course + 1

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
    const planSql = fs.readFileSync(path.join(process.cwd(), 'sql', 'fetch_active_educ_plans.sql'), 'utf8')
    const plans = await pool.request()
      .input('Nfirm', sql.Int, nfirm)
      .input('Year_Study', sql.Int, yearStudy)
      .input('Num_Term', sql.Int, numTerm)
      .input('Fk_Form_Educ', sql.Int, formEduc)
      .input('Educ_Level', sql.Int, educLevel)
      .query(planSql)

    const diagnostics = await pool.request()
      .input('Nfirm', sql.Int, nfirm)
      .input('Year_Enter', sql.Int, yearEnter)
      .input('Num_Term', sql.Int, numTerm)
      .input('Fk_Form_Educ', sql.Int, formEduc)
      .query(`
        WITH latest_status AS (
          SELECT s.FK_Entrant, s.FK_Status_Type,
            ROW_NUMBER() OVER (PARTITION BY s.FK_Entrant ORDER BY s.Status_Date DESC, s.PrK_Status DESC) AS rn
          FROM dbo.Status s
          WHERE s.NFirm = @Nfirm
        )
        SELECT
          py.FK_Plan AS plan_id,
          ep.Name_Plan AS plan_name,
          ep.Fk_Form_Educ AS form_educ_id,
          COUNT(DISTINCT CASE WHEN ls.rn = 1 AND ls.FK_Status_Type IN (1,2,3,4,5,9) THEN en.PrK_Entrant END) AS active_students,
          COUNT(DISTINCT CASE WHEN ct.PrK_Comp_Term IS NOT NULL THEN ct.PrK_Comp_Term END) AS term_components
        FROM dbo.Plan_Year_Enter py
        JOIN dbo.Educ_Plan ep ON ep.PrK_Plan = py.FK_Plan AND ep.Nfirm = py.Nfirm
        LEFT JOIN dbo.Group_Stud gs ON gs.FK_Plan_Year = py.PrK_Plan_Year AND gs.Nfirm = py.Nfirm
        LEFT JOIN dbo.Entrant en ON en.FK_Group_Stud = gs.PrK_Group_Stud AND en.Owner_Group = gs.Owner AND en.NFirm = gs.Nfirm
        LEFT JOIN latest_status ls ON ls.FK_Entrant = en.PrK_Entrant
        LEFT JOIN dbo.Subject_Name_Order sno ON sno.FK_Plan = ep.PrK_Plan AND sno.NFirm = ep.Nfirm
        LEFT JOIN dbo.Comp_Term ct ON ct.CodOrderID = sno.PrK_Subject_Order AND ct.NFirm = sno.NFirm
          AND ct.Num_Term = @Num_Term
          AND ct.Beg_Act <= @Year_Enter
          AND (ct.End_Act = 0 OR ct.End_Act >= @Year_Enter)
        WHERE py.Nfirm = @Nfirm
          AND py.Year_Enter = @Year_Enter
          AND (@Fk_Form_Educ = 0 OR ep.Fk_Form_Educ = @Fk_Form_Educ)
        GROUP BY py.FK_Plan, ep.Name_Plan, ep.Fk_Form_Educ
        ORDER BY active_students DESC, plan_id;

        SELECT id, [name], short_name FROM msu_sched.dbo.Educ_Level ORDER BY id;
        SELECT id, [name], short_name FROM msu_sched.dbo.Educ_Form ORDER BY id;
      `)

    console.log(JSON.stringify({
      context: { nfirm, yearStudy, numTerm, course, yearEnter, formEduc, educLevel },
      exactPlanQuery: plans.recordset,
      planDiagnostics: diagnostics.recordsets[0],
      educationLevels: diagnostics.recordsets[1],
      educationForms: diagnostics.recordsets[2]
    }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
