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
    connectionTimeout: 30000,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    const result = await pool.request().query(
      fs.readFileSync('sql/diagnose_plan_load_resolution.sql', 'utf8')
    )
    console.table(result.recordset)
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
