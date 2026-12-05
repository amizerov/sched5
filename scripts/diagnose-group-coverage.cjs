const fs = require('node:fs')
const path = require('node:path')
const sql = require('mssql')

function loadDotEnv() {
  const file = path.join(process.cwd(), '.env')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/)
    if (!match || process.env[match[1]]) continue
    process.env[match[1]] = match[2].replace(/^"|"$/g, '')
  }
}

loadDotEnv()

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  server: process.env.DB_SERVER,
  database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
  connectionTimeout: 30000,
  requestTimeout: 120000,
  options: { encrypt: false, trustServerCertificate: true, useUTC: false }
}

const auditSql = `
SET NOCOUNT ON;

SELECT [AudienceType] AS audience_type, COUNT(*) AS audience_count
FROM dbo.Audience
GROUP BY [AudienceType]
ORDER BY [AudienceType];

SELECT TOP (100)
    a.id AS audience_id, a.[Name] AS audience_name, a.expected_count,
    a.faculty_id, a.timetable_id, a.source_system, a.external_id
FROM dbo.Audience AS a
LEFT JOIN dbo.AudienceMember AS member ON member.audience_id = a.id
WHERE a.[AudienceType] = N'group'
GROUP BY a.id, a.[Name], a.expected_count, a.faculty_id, a.timetable_id, a.source_system, a.external_id
HAVING COUNT(member.id) = 0
ORDER BY a.id;

SELECT TOP (100)
    a.id AS audience_id, a.[Name] AS audience_name, a.expected_count,
    a.faculty_id, a.timetable_id, a.source_system, a.external_id
FROM dbo.Audience AS a
LEFT JOIN dbo.AudienceMember AS member ON member.audience_id = a.id
WHERE a.[AudienceType] = N'group' AND a.expected_count IS NOT NULL
GROUP BY a.id, a.[Name], a.expected_count, a.faculty_id, a.timetable_id, a.source_system, a.external_id
HAVING COUNT(member.id) = 0
ORDER BY a.id;

SELECT TOP (100)
    child.id AS subgroup_id, child.[Name] AS subgroup_name,
    child.parent_audience_id, parent.id AS parent_id, parent.[Name] AS parent_name,
    parent.[AudienceType] AS parent_type
FROM dbo.Audience AS child
LEFT JOIN dbo.Audience AS parent ON parent.id = child.parent_audience_id
WHERE child.[AudienceType] = N'subgroup'
  AND (child.parent_audience_id IS NULL OR parent.id IS NULL)
ORDER BY child.id;

SELECT TOP (100)
    child.id AS subgroup_id, child.[Name] AS subgroup_name,
    child.parent_audience_id, parent.id AS parent_id, parent.[Name] AS parent_name,
    parent.[AudienceType] AS parent_type
FROM dbo.Audience AS child
INNER JOIN dbo.Audience AS parent ON parent.id = child.parent_audience_id
WHERE child.[AudienceType] = N'subgroup'
  AND parent.[AudienceType] <> N'group'
ORDER BY child.id;

SELECT TOP (100)
    virtual_audience.id AS audience_id,
    virtual_audience.[Name] AS audience_name,
    series_ids.series_id,
    series_ids.series_count
FROM dbo.Audience AS virtual_audience
OUTER APPLY (
    SELECT COUNT(DISTINCT series_id) AS series_count,
           MIN(series_id) AS series_id
    FROM (
        SELECT xsa.series_id
        FROM dbo.x_Series_Audience AS xsa
        WHERE xsa.audience_id = virtual_audience.id
        UNION
        SELECT xpl.series_id
        FROM dbo.x_Series_PlanLoad AS xpl
        WHERE xpl.audience_id = virtual_audience.id
    ) AS related_series
) AS series_ids
WHERE virtual_audience.[AudienceType] = N'virtual'
ORDER BY virtual_audience.id;

SELECT TOP (100)
    stream.id AS stream_id, stream.[Name] AS stream_name,
    part.child_audience_id, child.[Name] AS child_name,
    child.[AudienceType] AS child_type
FROM dbo.Audience AS stream
INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = stream.id
LEFT JOIN dbo.Audience AS child ON child.id = part.child_audience_id
WHERE stream.[AudienceType] = N'stream'
  AND (child.id IS NULL OR child.[AudienceType] <> N'group')
ORDER BY stream.id, part.child_audience_id;

SELECT TOP (100)
    series_id, COUNT(*) AS plan_load_count,
    MIN(nfirm) AS first_faculty_id, MAX(nfirm) AS last_faculty_id
FROM dbo.x_Series_PlanLoad
GROUP BY series_id
HAVING COUNT(*) > 1
ORDER BY plan_load_count DESC, series_id;

SELECT TOP (100)
    series_id, COUNT(*) AS audience_count
FROM dbo.x_Series_Audience
GROUP BY series_id
HAVING COUNT(*) > 1
ORDER BY audience_count DESC, series_id;

SELECT TOP (100)
    plan_load.id AS plan_load_id,
    plan_load.series_id,
    plan_load.nfirm,
    plan_load.educ_plan_id,
    plan_load.sub_plan_id,
    plan_load.comp_term_id,
    plan_load.class_type_id,
    plan_load.audience_id AS plan_load_audience_id,
    COUNT(DISTINCT series_audience.audience_id) AS series_audience_count,
    COUNT(DISTINCT CASE
        WHEN series_audience.audience_id <> plan_load.audience_id
        THEN series_audience.audience_id
    END) AS mismatched_series_audience_count
FROM dbo.x_Series_PlanLoad AS plan_load
LEFT JOIN dbo.x_Series_Audience AS series_audience
    ON series_audience.series_id = plan_load.series_id
GROUP BY plan_load.id, plan_load.series_id, plan_load.nfirm,
    plan_load.educ_plan_id, plan_load.sub_plan_id, plan_load.comp_term_id,
    plan_load.class_type_id, plan_load.audience_id
HAVING COUNT(DISTINCT CASE
        WHEN series_audience.audience_id <> plan_load.audience_id
        THEN series_audience.audience_id
    END) > 0
    OR (plan_load.audience_id IS NULL AND COUNT(DISTINCT series_audience.audience_id) > 1)
ORDER BY plan_load.series_id, plan_load.id;
`

async function main() {
  const pool = await sql.connect(config)
  try {
    const result = await pool.request().query(auditSql)
    const output = result.recordsets.map((rows, index) => ({ index: index + 1, rows }))
    process.stdout.write(JSON.stringify(output, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  process.stderr.write(`diagnostic audit failed: ${error.message}\n`)
  process.exitCode = 1
})
