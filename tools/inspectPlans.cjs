const fs = require('fs')
const path = require('path')
const sql = require('mssql')

function loadDotEnv(filePath) {
  const text = fs.readFileSync(filePath, 'utf8')
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    let val = line.slice(idx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = val
  }
}

async function main() {
  const envPath = path.join(process.cwd(), '.env')
  if (fs.existsSync(envPath)) loadDotEnv(envPath)

  const cfg = {
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
      encrypt: false,
      trustServerCertificate: true
    }
  }

  if (!cfg.server || !cfg.user || !cfg.password || !cfg.database) {
    throw new Error('Missing DB_* env vars (DB_SERVER/DB_USER/DB_PASS/DB_NAME)')
  }

  const pool = await sql.connect(cfg)
  try {
    const r = await pool
      .request()
      .input('Nfirm', sql.Int, 3)
      .input('Year_Study', sql.Int, 2025)
      .input('Semester', sql.Int, 2)
      .input('Fk_Type', sql.Int, 1)
      .execute('am_GetActivePlansForStudyYear')

    const first = r.recordset && r.recordset[0] ? r.recordset[0] : null
    console.log('rows:', r.recordset ? r.recordset.length : 0)
    console.log('columns:', first ? Object.keys(first) : [])
    if (first) console.log('sample:', first)
  } finally {
    await pool.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
