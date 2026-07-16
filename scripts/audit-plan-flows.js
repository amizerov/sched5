const fs = require('fs')
const sql = require('mssql')

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const separator = line.indexOf('=')
  if (separator <= 0 || line.trimStart().startsWith('#')) continue
  const key = line.slice(0, separator).trim()
  let value = line.slice(separator + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1)
  }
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

  const result = await pool.request()
    .input('nfirm', sql.Int, Number(process.argv[2] || 5))
    .input('timetable_id', sql.Int, Number(process.argv[3] || 2190))
    .input('educ_plan_id', sql.Int, Number(process.argv[4] || 866))
    .input('year_enter', sql.Int, Number(process.argv[5] || 2023))
    .input('num_term', sql.Int, Number(process.argv[6] || 5))
    .query(fs.readFileSync('sql/audit_plan_flows.sql', 'utf8'))

  console.log(JSON.stringify(result.recordsets, null, 2))
  await pool.close()
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
