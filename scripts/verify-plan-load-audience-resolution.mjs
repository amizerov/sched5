import fs from 'node:fs'
import sql from 'mssql'
import { resolvePlanLoadAudienceAssignments } from '../lib/plan-load-audience-resolution.ts'

for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const separator = line.indexOf('=')
  if (separator <= 0 || line.trimStart().startsWith('#')) continue
  const key = line.slice(0, separator).trim()
  let value = line.slice(separator + 1).trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
  process.env[key] = value
}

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
await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)

try {
  const links = await transaction.request().query(`
    SELECT
      link.nfirm, link.sub_plan_id, link.comp_term_id, component.CodOrderID AS cod_order_id,
      link.subject_id, link.class_type_id, link.year_enter, link.num_term,
      link.hours_per_week, link.weeks_count
    FROM msu_sched.dbo.x_Series_PlanLoad AS link
    INNER JOIN dbo.Comp_Term AS component
      ON component.NFirm = link.nfirm
     AND component.PrK_Comp_Term = link.comp_term_id
    WHERE link.series_id = 1159
    ORDER BY link.comp_term_id;
  `)
  const planLoads = links.recordset.map((row) => ({
    nfirm: Number(row.nfirm),
    subPlanId: Number(row.sub_plan_id),
    compTermId: Number(row.comp_term_id),
    codOrderId: Number(row.cod_order_id),
    subjectId: Number(row.subject_id),
    classTypeId: Number(row.class_type_id),
    yearEnter: Number(row.year_enter),
    numTerm: Number(row.num_term),
    hoursPerWeek: Number(row.hours_per_week),
    weeksCount: Number(row.weeks_count),
    specialTreatmentId: null,
    audienceId: null,
    sourceAudienceIds: [78],
    preserveWithoutAudience: false
  }))

  const first = await resolvePlanLoadAudienceAssignments(transaction, {
    timetableId: 2190,
    educPlanId: 866,
    planLoads
  })
  const second = await resolvePlanLoadAudienceAssignments(transaction, {
    timetableId: 2190,
    educPlanId: 866,
    planLoads
  })
  const preservedRepair = await resolvePlanLoadAudienceAssignments(transaction, {
    timetableId: 2190,
    educPlanId: 866,
    planLoads: planLoads.map((load) => ({ ...load, preserveWithoutAudience: true }))
  })
  const idsFirst = first.map((load) => load.audienceId)
  const idsSecond = second.map((load) => load.audienceId)
  const details = idsFirst.length
    ? await transaction.request().query(`
        SELECT audience.id, audience.[Code], COUNT(DISTINCT member.student_id) AS member_count
        FROM msu_sched.dbo.Audience AS audience
        LEFT JOIN msu_sched.dbo.AudienceMember AS member ON member.audience_id = audience.id
        WHERE audience.id IN (${idsFirst.map(Number).join(',')})
        GROUP BY audience.id, audience.[Code]
        ORDER BY audience.id;
      `)
    : { recordset: [] }

  console.log(JSON.stringify({
    sourceAudienceId: 78,
    inputPlanLoads: planLoads.length,
    positiveIntersections: first.length,
    repairedSeriesLinksPreserved: preservedRepair.length,
    repairedAssignments: preservedRepair.filter((load) => load.audienceId != null).length,
    repairedNullAssignments: preservedRepair.filter((load) => load.audienceId == null).length,
    reusedOnSecondSave: JSON.stringify(idsFirst) === JSON.stringify(idsSecond),
    projections: details.recordset
  }, null, 2))
} finally {
  await transaction.rollback()
  await pool.close()
}
