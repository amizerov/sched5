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
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()
  const transaction = new sql.Transaction(pool)
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const executeAttach = () => transaction.request()
      .input('series_id', sql.Int, 1117)
      .input('nfirm', sql.Int, 5)
      .input('timetable_id', sql.Int, 2190)
      .input('educ_plan_id', sql.Int, 866)
      .input('sub_plan_id', sql.Int, 2854)
      .input('sub_plan_num', sql.Int, 8)
      .input('comp_term_id', sql.Int, 2169)
      .input('subject_id', sql.Int, 186)
      .input('class_type_id', sql.Int, 1)
      .input('hours_per_week', sql.Decimal(10, 2), 2)
      .input('weeks_count', sql.Int, 18)
      .input('year_enter', sql.Int, 2023)
      .input('academic_year_start', sql.Int, 2025)
      .input('num_term', sql.Int, 5)
      .input('kurs', sql.Int, 3)
      .input('type_business_id', sql.Int, 1)
      .input('form_educ_id', sql.Int, 1)
      .input('max_capacity', sql.Int, Number(process.argv[2] ?? 6))
      .input('audience_name', sql.NVarChar(255), 'Проверка общей серии')
      .query(fs.readFileSync('sql/attach_plan_load_to_series.sql', 'utf8'))
    const firstResult = await executeAttach()
    const secondResult = await executeAttach()
    console.log(JSON.stringify({
      transaction: 'validated twice and rolled back',
      firstResult: firstResult.recordset?.[0] ?? null,
      secondResult: secondResult.recordset?.[0] ?? null
    }))
  } finally {
    await transaction.rollback()
    await pool.close()
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
