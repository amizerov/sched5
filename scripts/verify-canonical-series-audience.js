const fs = require('fs')
const sql = require('mssql')
const ts = require('typescript')

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const separator = line.indexOf('=')
  if (separator <= 0 || line.trimStart().startsWith('#')) continue
  const key = line.slice(0, separator).trim()
  let value = line.slice(separator + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
  process.env[key] = value
}

function loadResolver() {
  const source = fs.readFileSync('lib/plan-load-audience-resolution.ts', 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText
  const loaded = { exports: {} }
  Function('require', 'module', 'exports', compiled)(require, loaded, loaded.exports)
  return loaded.exports.resolvePlanLoadAudienceAssignments
}

async function main() {
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    connectionTimeout: 30000,
    requestTimeout: 120000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()
  const transaction = pool.transaction()
  let active = false

  try {
    await transaction.begin()
    active = true
    const links = await transaction.request().query(`
      SELECT nfirm, sub_plan_id, comp_term_id, subject_id, class_type_id,
             year_enter, num_term, hours_per_week, weeks_count, audience_id
      FROM msu_sched.dbo.x_Series_PlanLoad
      WHERE series_id = 1160
      ORDER BY sub_plan_id;
    `)
    const resolveAssignments = loadResolver()
    const resolved = await resolveAssignments(transaction, {
      timetableId: 2203,
      educPlanId: 866,
      planLoads: links.recordset.map((row) => ({
        nfirm: Number(row.nfirm),
        subPlanId: Number(row.sub_plan_id),
        compTermId: Number(row.comp_term_id),
        subjectId: Number(row.subject_id),
        classTypeId: Number(row.class_type_id),
        yearEnter: Number(row.year_enter),
        numTerm: Number(row.num_term),
        hoursPerWeek: Number(row.hours_per_week),
        weeksCount: Number(row.weeks_count),
        audienceId: null,
        sourceAudienceIds: [130]
      }))
    })
    console.log(JSON.stringify({
      loadCount: resolved.length,
      audienceIds: Array.from(new Set(resolved.map((load) => load.audienceId))),
      subPlanIds: resolved.map((load) => load.subPlanId)
    }, null, 2))
    await transaction.rollback()
    active = false
  } finally {
    if (active) try { await transaction.rollback() } catch {}
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
