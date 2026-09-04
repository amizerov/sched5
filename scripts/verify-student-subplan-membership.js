const assert = require('node:assert/strict')
const fs = require('node:fs')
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

function stripBlock(source, beginText, endText) {
  const begin = source.indexOf(beginText)
  const end = source.indexOf(endText)
  assert.ok(begin >= 0 && end > begin, `Missing ${beginText}/${endText}`)
  return source.slice(0, begin) + source.slice(end + endText.length)
}

function afterMarker(source, marker) {
  const markerIndex = source.indexOf(marker)
  assert.ok(markerIndex >= 0, `Missing ${marker}`)
  return source.slice(markerIndex + marker.length).trim()
}

function uniqueCount(rows, value) {
  return new Set(rows.map(value).filter((item) => item != null)).size
}

async function main() {
  const input = {
    nFirm: Number(process.argv[2] || 1),
    planId: Number(process.argv[3] || 671),
    academicYear: Number(process.argv[4] || 2026),
    course: Number(process.argv[5] || 1),
    semesterInCourse: Number(process.argv[6] || 1)
  }
  const yearEnter = input.academicYear - input.course + 1
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    const activeSql = fs.readFileSync('sql/fetch_active_subplans.sql', 'utf8')
    const disciplineSql = stripBlock(
      fs.readFileSync('sql/fetch_plan_disciplines.sql', 'utf8'),
      '-- TEST_PARAMS_BEGIN',
      '-- TEST_PARAMS_END'
    )
    const listenerSql = afterMarker(
      fs.readFileSync('sql/fetch_plan_flow_listeners.sql', 'utf8'),
      '-- APP_QUERY_BEGIN'
    )
    const sourceSql = afterMarker(
      fs.readFileSync('sql/verify_student_subplan_membership.sql', 'utf8'),
      '-- APP_QUERY_BEGIN'
    )

    const [activeResult, disciplineResult, listenerResult, sourceResult] = await Promise.all([
      pool.request()
        .input('NFirm', sql.Int, input.nFirm)
        .input('PrK_Plan', sql.Int, input.planId)
        .input('YearEnter', sql.Int, yearEnter)
        .query(activeSql),
      pool.request()
        .input('NFirm', sql.Int, input.nFirm)
        .input('PrK_Plan', sql.Int, input.planId)
        .input('Sub_Plan_ID', sql.Int, null)
        .input('AcademicYear', sql.Int, input.academicYear)
        .input('Course', sql.Int, input.course)
        .input('SemesterInCourse', sql.Int, input.semesterInCourse)
        .query(disciplineSql),
      pool.request()
        .input('nfirm', sql.Int, input.nFirm)
        .input('educ_plan_id', sql.Int, input.planId)
        .input('year_enter', sql.Int, yearEnter)
        .query(listenerSql),
      pool.request()
        .input('NFirm', sql.Int, input.nFirm)
        .input('PrK_Plan', sql.Int, input.planId)
        .input('YearEnter', sql.Int, yearEnter)
        .query(sourceSql)
    ])

    const activeRows = activeResult.recordset || []
    const disciplineRows = disciplineResult.recordset || []
    const listenerRows = listenerResult.recordsets?.[0] || []
    const sourceRows = sourceResult.recordset || []
    const expectedIds = input.planId === 671 ? [2470, 2218, 2219, 2220, 2221, 2222] : []
    const actualIds = activeRows.map((row) => Number(row.Sub_Plan_ID))
    for (const expectedId of expectedIds) assert.ok(actualIds.includes(expectedId), `Missing subplan ${expectedId}`)

    const summary = activeRows.map((subplan) => {
      const subPlanId = Number(subplan.Sub_Plan_ID)
      const loads = disciplineRows.filter((row) => Number(row.Sub_Plan_ID) === subPlanId)
      const listeners = listenerRows.filter((row) => Number(row.sub_plan_id) === subPlanId)
      const disciplineStudentCount = loads.length ? Number(loads[0].Student_Count) : Number(subplan.Active_Students)
      const disciplineGroupCount = loads.length ? Number(loads[0].Group_Count) : Number(subplan.Active_Groups)
      const listenerUniqueStudents = uniqueCount(listeners, (row) => Number(row.student_id) || null)
      const listenerUniqueGroups = uniqueCount(
        listeners,
        (row) => row.group_id == null ? null : `${String(row.group_owner)}|${Number(row.group_id)}`
      )

      assert.equal(Number(subplan.Active_Students), listenerUniqueStudents, `active/listener students for ${subPlanId}`)
      assert.equal(Number(subplan.Active_Groups), listenerUniqueGroups, `active/listener groups for ${subPlanId}`)
      assert.equal(disciplineStudentCount, listenerUniqueStudents, `discipline/listener students for ${subPlanId}`)
      assert.equal(disciplineGroupCount, listenerUniqueGroups, `discipline/listener groups for ${subPlanId}`)

      return {
        subPlanId,
        subPlanNum: Number(subplan.Sub_Plan_Num),
        subPlanName: String(subplan.Sub_Plan_Name || '').trim(),
        groupCount: disciplineGroupCount,
        studentCount: disciplineStudentCount,
        disciplineRows: loads.length,
        listenerUniqueStudents,
        listenerUniqueGroups
      }
    })

    console.log(JSON.stringify({ input: { ...input, yearEnter }, summary, membershipSources: sourceRows }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
