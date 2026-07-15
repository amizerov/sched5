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
  const context = await pool.request()
    .input('nfirm', sql.Int, 5)
    .input('comp_term_id', sql.Int, 2169)
    .query(fs.readFileSync('sql/diagnose_plan_load_for_shared_series.sql', 'utf8'))
  const row = context.recordset?.[0]
  if (!row) throw new Error('CompTerm 2169 not found')
  const classTypeId = Number(row.Lect_Load) > 0 ? 1 : Number(row.Lab_Load) > 0 ? 3 : 2
  const hours = classTypeId === 1 ? row.Lect_Load : classTypeId === 3 ? row.Lab_Load : row.Sem_Load
  const candidates = await pool.request()
    .input('nfirm', sql.Int, 5)
    .input('timetable_id', sql.Int, 2190)
    .input('educ_plan_id', sql.Int, Number(row.educ_plan_id))
    .input('sub_plan_id', sql.Int, Number(row.sub_plan_id))
    .input('sub_plan_num', sql.Int, Number(row.sub_plan_num))
    .input('comp_term_id', sql.Int, 2169)
    .input('subject_id', sql.Int, Number(row.subject_id))
    .input('class_type_id', sql.Int, classTypeId)
    .input('hours_per_week', sql.Decimal(10, 2), Number(hours))
    .input('weeks_count', sql.Int, Number(row.Quan_Week))
    .input('year_enter', sql.Int, 2023)
    .input('academic_year_start', sql.Int, 2025)
    .input('kurs', sql.Int, 3)
    .input('type_business_id', sql.Int, 1)
    .input('preferred_prepod_id', sql.Int, null)
    .query(fs.readFileSync('sql/fetch_compatible_series_candidates.sql', 'utf8'))
  console.log(JSON.stringify({ context: row, candidateCount: candidates.recordset.length, candidates: candidates.recordset }, null, 2))
  await pool.close()
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
