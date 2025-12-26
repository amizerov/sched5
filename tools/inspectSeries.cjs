const fs = require('fs');
const path = require('path');
const sql = require('mssql');

function loadDotEnv(dotEnvPath) {
  const fullPath = path.resolve(dotEnvPath);
  const text = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

async function main() {
  loadDotEnv(path.join(__dirname, '..', '.env'));

  const cfg = {
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
      encrypt: false,
      trustServerCertificate: true,
    },
  };

  const pool = await sql.connect(cfg);

  const cols = await pool.request().query(`
    SELECT
      c.ORDINAL_POSITION,
      c.COLUMN_NAME,
      c.DATA_TYPE,
      c.IS_NULLABLE
    FROM msu_sched.INFORMATION_SCHEMA.COLUMNS c
    WHERE c.TABLE_NAME = 'Series'
    ORDER BY c.ORDINAL_POSITION
  `);

  console.log('msu_sched..Series columns:');
  for (const r of cols.recordset || []) {
    console.log(`${r.ORDINAL_POSITION}. ${r.COLUMN_NAME} (${r.DATA_TYPE}) nullable=${r.IS_NULLABLE}`);
  }

  const sample = await pool.request().query('SELECT TOP 3 * FROM msu_sched.dbo.Series ORDER BY id DESC');
  console.log('\nSample rows:');
  console.log(JSON.stringify(sample.recordset, null, 2));

  await pool.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
