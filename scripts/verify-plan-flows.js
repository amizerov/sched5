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

const connection = (database) => new sql.ConnectionPool({
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  server: process.env.DB_SERVER,
  database,
  connectionTimeout: 30000,
  requestTimeout: 60000,
  options: { encrypt: false, trustServerCertificate: true }
})

async function main() {
  const nfirm = Number(process.argv[2] || 5)
  const timetableId = Number(process.argv[3] || 2190)
  const educPlanId = Number(process.argv[4] || 866)
  const yearEnter = Number(process.argv[5] || 2023)
  const numTerm = Number(process.argv[6] || 5)
  const academicYearStart = Number(process.argv[7] || 2025)
  const kurs = Number(process.argv[8] || 3)

  const mainPool = await connection(process.env.DB_NAME).connect()
  const detailsPool = await connection(process.env.MSU_SCHED_DB_NAME || 'msu_sched').connect()

  try {
    const loadsStartedAt = performance.now()
    const loads = await mainPool.request()
      .input('nfirm', sql.Int, nfirm)
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('year_enter', sql.Int, yearEnter)
      .input('num_term', sql.Int, numTerm)
      .query(fs.readFileSync('sql/fetch_plan_flow_loads.sql', 'utf8'))
    const loadsMs = performance.now() - loadsStartedAt

    const runtimeStartedAt = performance.now()
    const runtime = await detailsPool.request()
      .input('nfirm', sql.Int, nfirm)
      .input('timetable_id', sql.Int, timetableId)
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('year_enter', sql.Int, yearEnter)
      .input('num_term', sql.Int, numTerm)
      .input('academic_year_start', sql.Int, academicYearStart)
      .input('kurs', sql.Int, kurs)
      .query(fs.readFileSync('sql/fetch_plan_flow_runtime.sql', 'utf8'))
    const runtimeMs = performance.now() - runtimeStartedAt

    const audienceRows = runtime.recordsets[0]
    const linkRows = runtime.recordsets[1]
    const audienceByContext = new Map()
    for (const row of audienceRows) {
      const key = `${row.subplan_id}|${row.subject_id == null ? '*' : row.subject_id}`
      const bucket = audienceByContext.get(key) || { ids: new Set(), students: new Set() }
      bucket.ids.add(Number(row.audience_id))
      if (row.student_id != null) bucket.students.add(Number(row.student_id))
      audienceByContext.set(key, bucket)
    }
    const linkedLoads = new Set(linkRows.map((row) => `${row.comp_term_id}|${row.class_type_id}`))
    const eligible = loads.recordset.filter((row) => {
      const exact = audienceByContext.get(`${row.sub_plan_id}|${row.subject_id}`)
      const generic = audienceByContext.get(`${row.sub_plan_id}|*`)
      const audience = exact || generic
      return audience?.ids.size === 1 && !linkedLoads.has(`${row.comp_term_id}|${row.class_type_id}`)
    })
    const clusterCounts = new Map()
    for (const row of eligible) {
      const key = [row.subject_id, row.class_type_id, Number(row.hours_per_week), row.weeks_count, row.replacement_kind, row.special_treatment_id || 0].join('|')
      const bucket = clusterCounts.get(key) || { subjectName: row.subject_name, classType: row.class_type_name, loads: [] }
      bucket.loads.push({ compTermId: row.comp_term_id, subPlanId: row.sub_plan_id })
      clusterCounts.set(key, bucket)
    }
    const eligibleClusters = Array.from(clusterCounts.values()).filter((cluster) => cluster.loads.length >= 2)

    const result = {
      context: { nfirm, timetableId, educPlanId, yearEnter, numTerm, academicYearStart, kurs },
      timingsMs: { loads: Number(loadsMs.toFixed(1)), runtime: Number(runtimeMs.toFixed(1)) },
      loadCount: loads.recordset.length,
      loadSample: loads.recordset.slice(0, 5).map((row) => ({
        compTermId: row.comp_term_id,
        subPlanId: row.sub_plan_id,
        subjectId: row.subject_id,
        classTypeId: row.class_type_id,
        hoursPerWeek: row.hours_per_week,
        weeksCount: row.weeks_count
      })),
      runtimeRecordsetCounts: runtime.recordsets.map((recordset) => recordset.length),
      eligibleUncoveredLoadCount: eligible.length,
      eligibleMultiLoadClusters: eligibleClusters,
      audienceSample: runtime.recordsets[0].slice(0, 5),
      planLoadLinkSample: runtime.recordsets[1].slice(0, 5),
      existingSeriesSample: runtime.recordsets[3].slice(0, 5)
    }
    console.log(JSON.stringify(result, null, 2))
  } finally {
    await Promise.all([mainPool.close(), detailsPool.close()])
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
