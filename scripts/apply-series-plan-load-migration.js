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
  const common = {
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    options: { encrypt: false, trustServerCertificate: true }
  }
  const schedPool = await new sql.ConnectionPool({
    ...common,
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched'
  }).connect()
  await schedPool.request().query(fs.readFileSync('sql/create_series_plan_load_links.sql', 'utf8'))
  await schedPool.close()

  const mainPool = await new sql.ConnectionPool({ ...common, database: process.env.DB_NAME }).connect()
  const backfill = await mainPool.request().query(fs.readFileSync('sql/backfill_series_plan_load_links.sql', 'utf8'))
  await mainPool.close()
  console.log(JSON.stringify({ migration: 'applied', backfilled: backfill.recordset?.[0]?.inserted_count ?? 0 }))
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
