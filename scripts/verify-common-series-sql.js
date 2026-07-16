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
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    connectionTimeout: 30000,
    requestTimeout: 60000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()
  const transaction = pool.transaction()
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
  try {
    const request = transaction.request()
      .input('timetable_id', sql.Int, 2190)
      .input('educ_plan_id', sql.Int, 866)
      .input('nfirm', sql.Int, 5)
      .input('subject_id', sql.Int, 186)
      .input('subject_name', sql.NVarChar(500), 'SQL validation only')
      .input('class_type_id', sql.Int, 1)
      .input('hours_per_week', sql.Decimal(8, 2), 2)
      .input('weeks_count', sql.Int, 18)
      .input('year_enter', sql.Int, 2023)
      .input('num_term', sql.Int, 5)
      .input('academic_year_start', sql.Int, 2025)
      .input('kurs', sql.Int, 3)
      .input('prepod_id', sql.Int, null)
      .input('prepod_name', sql.NVarChar(255), null)
      .input('series_name', sql.NVarChar(200), 'SQL validation only')

    const rows = []
    for (let index = 0; index < 2; index += 1) {
      const prefix = `validation_${index}`
      request
        .input(`${prefix}_nfirm`, sql.Int, 5)
        .input(`${prefix}_subplan`, sql.Int, 2850 + index)
        .input(`${prefix}_compterm`, sql.Int, 2147483600 + index)
        .input(`${prefix}_codorder`, sql.Int, 2147483600 + index)
        .input(`${prefix}_subject`, sql.Int, 186)
        .input(`${prefix}_classtype`, sql.Int, 1)
        .input(`${prefix}_yearenter`, sql.Int, 2023)
        .input(`${prefix}_numterm`, sql.Int, 5)
        .input(`${prefix}_hours`, sql.Decimal(8, 2), 2)
        .input(`${prefix}_weeks`, sql.Int, 18)
        .input(`${prefix}_specialtreatment`, sql.Int, null)
        .input(`${prefix}_audience`, sql.Int, 1)
      rows.push(`(@${prefix}_nfirm, @${prefix}_subplan, @${prefix}_compterm, @${prefix}_codorder, @${prefix}_subject, @${prefix}_classtype, @${prefix}_yearenter, @${prefix}_numterm, @${prefix}_hours, @${prefix}_weeks, @${prefix}_specialtreatment, @${prefix}_audience)`)
    }

    const query = fs.readFileSync('sql/create_common_series.sql', 'utf8')
      .replace('/*PLAN_LOAD_VALUES*/', rows.join(',\n'))
    try {
      await request.query(query)
      throw new Error('Validation unexpectedly inserted a series')
    } catch (error) {
      if (Number(error.number) === 50000) {
        console.log(JSON.stringify({ compiled: true, validationStoppedBeforeInsert: true, message: error.message }, null, 2))
      } else {
        throw error
      }
    }
  } finally {
    try { await transaction.rollback() } catch {}
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
