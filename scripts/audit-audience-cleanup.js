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
  const listContextsOnly = String(process.argv[2] || '').toLowerCase() === 'contexts'
  const verifyCleanupOnly = String(process.argv[2] || '').toLowerCase() === 'verify'
  const allContexts = String(process.argv[2] || '').toLowerCase() === 'all'
  const summaryOnly = process.argv.includes('--summary')
  const timetableId = allContexts ? 0 : Number(process.argv[2] || 2190)
  const educPlanId = allContexts ? 0 : Number(process.argv[3] || 866)
  const pool = await new sql.ConnectionPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.MSU_SCHED_DB_NAME || 'msu_sched',
    connectionTimeout: 30000,
    requestTimeout: 120000,
    options: { encrypt: false, trustServerCertificate: true }
  }).connect()

  try {
    if (verifyCleanupOnly) {
      const verification = await pool.request().query(`
        ;WITH PlanLoadBackedSeries AS
        (
          SELECT DISTINCT series_id FROM dbo.x_Series_PlanLoad
        ),
        MissingSeriesAudiences AS
        (
          SELECT link.series_id, link.audience_id
          FROM dbo.x_Series_PlanLoad AS link
          WHERE link.audience_id IS NOT NULL
          EXCEPT
          SELECT xsa.series_id, xsa.audience_id
          FROM dbo.x_Series_Audience AS xsa
          INNER JOIN PlanLoadBackedSeries AS backed ON backed.series_id = xsa.series_id
        ),
        ExtraSeriesAudiences AS
        (
          SELECT xsa.series_id, xsa.audience_id
          FROM dbo.x_Series_Audience AS xsa
          INNER JOIN PlanLoadBackedSeries AS backed ON backed.series_id = xsa.series_id
          EXCEPT
          SELECT link.series_id, link.audience_id
          FROM dbo.x_Series_PlanLoad AS link
          WHERE link.audience_id IS NOT NULL
        )
        SELECT
          (SELECT COUNT(*) FROM dbo.x_Series_PlanLoad WHERE audience_id IS NOT NULL) AS assigned_plan_load_links,
          (SELECT COUNT(*) FROM dbo.x_Series_PlanLoad WHERE audience_id IS NULL) AS unassigned_plan_load_links,
          (SELECT COUNT(*) FROM MissingSeriesAudiences) AS missing_series_audience_rows,
          (SELECT COUNT(*) FROM ExtraSeriesAudiences) AS extra_series_audience_rows,
          (SELECT COUNT(*) FROM dbo.x_Series_PlanLoad WHERE id IN (11,12,13,16,20,21,22,23,26,27,28,29,30,31,98,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120) AND audience_id IS NOT NULL) AS remaining_known_bad_assignments,
          (SELECT COUNT(*) FROM dbo.Audience WHERE id IN (5,9,20,27,28,38,43,54,55,56,57,59,60,104)) AS remaining_deleted_audiences,
          (SELECT COUNT(*) FROM dbo.Audience WHERE id = 78) AS a78_exists,
          (SELECT COUNT(*) FROM dbo.AudienceMember WHERE audience_id = 78) AS a78_members,
          (SELECT COUNT(*) FROM dbo.Audience WHERE id = 79) AS a79_exists,
          (SELECT COUNT(*) FROM dbo.AudienceMember WHERE audience_id = 79) AS a79_members,
          (SELECT COUNT(*) FROM dbo.Audience WHERE id IN (95,96,97,98)) AS valid_plan_load_audiences;

        ;WITH PlanLoadBackedSeries AS
        (
          SELECT DISTINCT series_id FROM dbo.x_Series_PlanLoad
        )
        SELECT
          xsa.id AS x_series_audience_id,
          xsa.series_id,
          xsa.audience_id,
          audience.[Name] AS audience_name
        FROM dbo.x_Series_Audience AS xsa
        INNER JOIN PlanLoadBackedSeries AS backed ON backed.series_id = xsa.series_id
        LEFT JOIN dbo.Audience AS audience ON audience.id = xsa.audience_id
        WHERE NOT EXISTS
        (
          SELECT 1 FROM dbo.x_Series_PlanLoad AS link
          WHERE link.series_id = xsa.series_id
            AND link.audience_id = xsa.audience_id
        )
        ORDER BY xsa.series_id, xsa.audience_id;
      `)
      console.log(JSON.stringify({
        summary: verification.recordsets[0]?.[0],
        extraSeriesAudiences: verification.recordsets[1]
      }, null, 2))
      return
    }
    if (listContextsOnly) {
      const contexts = await pool.request().query(`
        SELECT
          seriesRow.timetable_id,
          link.educ_plan_id,
          COUNT(*) AS link_count,
          COUNT(DISTINCT link.series_id) AS series_count
        FROM dbo.x_Series_PlanLoad AS link
        INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = link.series_id
        GROUP BY seriesRow.timetable_id, link.educ_plan_id
        ORDER BY seriesRow.timetable_id, link.educ_plan_id;
      `)
      console.log(JSON.stringify(contexts.recordset, null, 2))
      return
    }
    const result = await pool.request()
      .input('timetable_id', sql.Int, timetableId)
      .input('educ_plan_id', sql.Int, educPlanId)
      .input('all_contexts', sql.Bit, allContexts)
      .query(`
        SET NOCOUNT ON;

        SELECT
          ISNULL(source_system, N'<NULL>') AS source_system,
          COUNT(*) AS audience_count,
          SUM(CASE WHEN ISNULL(is_active, 1) = 1 THEN 1 ELSE 0 END) AS active_count,
          MIN(id) AS min_id,
          MAX(id) AS max_id
        FROM dbo.Audience
        GROUP BY source_system
        ORDER BY source_system;

        ;WITH DirectMembers AS
        (
          SELECT audience_id, COUNT(DISTINCT student_id) AS member_count
          FROM dbo.AudienceMember
          GROUP BY audience_id
        ),
        ExpandedMembers AS
        (
          SELECT a.id AS audience_id, member.student_id
          FROM dbo.Audience AS a
          INNER JOIN dbo.AudienceMember AS member ON member.audience_id = a.id
          UNION
          SELECT part.parent_audience_id, member.student_id
          FROM dbo.AudiencePart AS part
          INNER JOIN dbo.AudienceMember AS member ON member.audience_id = part.child_audience_id
        ),
        ExpandedCounts AS
        (
          SELECT audience_id, COUNT(DISTINCT student_id) AS expanded_member_count
          FROM ExpandedMembers
          GROUP BY audience_id
        ),
        PlanLoadUsage AS
        (
          SELECT audience_id, COUNT(*) AS plan_load_count, COUNT(DISTINCT series_id) AS plan_load_series_count
          FROM dbo.x_Series_PlanLoad
          WHERE audience_id IS NOT NULL
          GROUP BY audience_id
        ),
        SeriesUsage AS
        (
          SELECT audience_id, COUNT(DISTINCT series_id) AS series_audience_count
          FROM dbo.x_Series_Audience
          GROUP BY audience_id
        )
        SELECT
          audience.id,
          audience.[Code],
          audience.[Name],
          audience.AudienceType,
          audience.source_system,
          audience.scope_type,
          audience.timetable_id,
          (SELECT COUNT(DISTINCT link.plan_id) FROM dbo.AudiencePlan AS link WHERE link.audience_id = audience.id) AS plan_count,
          (SELECT COUNT(DISTINCT link.subplan_id) FROM dbo.AudienceSubplan AS link WHERE link.audience_id = audience.id) AS subplan_count,
          audience.subject_id,
          audience.year_enter,
          audience.num_term,
          audience.expected_count,
          ISNULL(direct.member_count, 0) AS direct_member_count,
          ISNULL(expanded.expanded_member_count, 0) AS expanded_member_count,
          ISNULL(planUsage.plan_load_count, 0) AS plan_load_count,
          ISNULL(planUsage.plan_load_series_count, 0) AS plan_load_series_count,
          ISNULL(seriesUsage.series_audience_count, 0) AS series_audience_count,
          audience.created_at,
          audience.updated_at
        FROM dbo.Audience AS audience
        LEFT JOIN DirectMembers AS direct ON direct.audience_id = audience.id
        LEFT JOIN ExpandedCounts AS expanded ON expanded.audience_id = audience.id
        LEFT JOIN PlanLoadUsage AS planUsage ON planUsage.audience_id = audience.id
        LEFT JOIN SeriesUsage AS seriesUsage ON seriesUsage.audience_id = audience.id
        WHERE @all_contexts = 1
           OR audience.timetable_id = @timetable_id
           OR audience.id IN
           (
             SELECT link.audience_id
             FROM dbo.x_Series_PlanLoad AS link
             INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = link.series_id
          WHERE (@all_contexts = 1 OR seriesRow.timetable_id = @timetable_id)
               AND link.educ_plan_id = @educ_plan_id
               AND link.audience_id IS NOT NULL
           )
        ORDER BY audience.id;

        ;WITH RelevantLinks AS
        (
          SELECT link.*
          FROM dbo.x_Series_PlanLoad AS link
          INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = link.series_id
          WHERE (@all_contexts = 1 OR seriesRow.timetable_id = @timetable_id)
            AND (@all_contexts = 1 OR link.educ_plan_id = @educ_plan_id)
        ),
        LatestStatus AS
        (
          SELECT
            statusRow.NFirm,
            statusRow.FK_Entrant,
            statusRow.FK_Status_Type,
            ROW_NUMBER() OVER
            (
              PARTITION BY statusRow.NFirm, statusRow.FK_Entrant
              ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC
            ) AS rn
          FROM NewStud.dbo.Status AS statusRow
          WHERE EXISTS (SELECT 1 FROM RelevantLinks AS link WHERE link.nfirm = statusRow.NFirm)
        ),
        TargetStudents AS
        (
          SELECT DISTINCT link.id AS link_id, entrant.PrK_Entrant AS student_id
          FROM RelevantLinks AS link
          INNER JOIN NewStud.dbo.Sub_Plan AS subPlan
            ON subPlan.NFirm = link.nfirm
           AND subPlan.PrK_Sub_Plan = link.sub_plan_id
           AND subPlan.FK_Plan = link.educ_plan_id
           AND ISNULL(subPlan.IsExt, 0) <> 55
          INNER JOIN NewStud.dbo.Plan_Year_Enter AS planYear
            ON planYear.NFirm = link.nfirm
           AND planYear.FK_Plan = link.educ_plan_id
           AND planYear.Year_Enter = link.year_enter
          INNER JOIN NewStud.dbo.Group_Stud AS studentGroup
            ON studentGroup.NFirm = planYear.NFirm
           AND studentGroup.FK_Plan_Year = planYear.PrK_Plan_Year
          INNER JOIN NewStud.dbo.Entrant AS entrant
            ON entrant.NFirm = studentGroup.NFirm
           AND entrant.FK_Group_Stud = studentGroup.PrK_Group_Stud
           AND entrant.Owner_Group = studentGroup.Owner
          INNER JOIN LatestStatus AS activeStatus
            ON activeStatus.NFirm = entrant.NFirm
           AND activeStatus.FK_Entrant = entrant.PrK_Entrant
           AND activeStatus.rn = 1
           AND activeStatus.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
          WHERE subPlan.Sub_Plan_Num = 0
             OR studentGroup.FK_Sub_Plan = link.sub_plan_id
             OR EXISTS
             (
               SELECT 1
               FROM NewStud.dbo.Entrant_Subplan AS entrantSubPlan
               WHERE entrantSubPlan.Nfirm = link.nfirm
                 AND entrantSubPlan.FK_Entrant = entrant.PrK_Entrant
                 AND entrantSubPlan.FK_Sub_Plan = link.sub_plan_id
             )
        ),
        AudienceStudents AS
        (
          SELECT DISTINCT link.id AS link_id, member.student_id
          FROM RelevantLinks AS link
          INNER JOIN dbo.AudienceMember AS member ON member.audience_id = link.audience_id
          UNION
          SELECT DISTINCT link.id AS link_id, member.student_id
          FROM RelevantLinks AS link
          INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = link.audience_id
          INNER JOIN dbo.AudienceMember AS member ON member.audience_id = part.child_audience_id
        )
        SELECT
          link.id AS link_id,
          link.series_id,
          link.comp_term_id,
          link.sub_plan_id,
          link.class_type_id,
          link.audience_id,
          audience.[Name] AS audience_name,
          (SELECT COUNT(*) FROM TargetStudents AS target WHERE target.link_id = link.id) AS target_count,
          (SELECT COUNT(*) FROM AudienceStudents AS member WHERE member.link_id = link.id) AS audience_count,
          (
            SELECT COUNT(*) FROM AudienceStudents AS member
            WHERE member.link_id = link.id
              AND EXISTS (SELECT 1 FROM TargetStudents AS target WHERE target.link_id = link.id AND target.student_id = member.student_id)
          ) AS intersection_count,
          (
            SELECT COUNT(*) FROM AudienceStudents AS member
            WHERE member.link_id = link.id
              AND NOT EXISTS (SELECT 1 FROM TargetStudents AS target WHERE target.link_id = link.id AND target.student_id = member.student_id)
          ) AS invalid_count,
          CASE
            WHEN link.audience_id IS NULL THEN N'NO_AUDIENCE'
            WHEN NOT EXISTS (SELECT 1 FROM AudienceStudents AS member WHERE member.link_id = link.id) THEN N'EMPTY_AUDIENCE'
            WHEN NOT EXISTS
            (
              SELECT 1 FROM AudienceStudents AS member
              WHERE member.link_id = link.id
                AND EXISTS (SELECT 1 FROM TargetStudents AS target WHERE target.link_id = link.id AND target.student_id = member.student_id)
            ) THEN N'ZERO_INTERSECTION'
            WHEN EXISTS
            (
              SELECT 1 FROM AudienceStudents AS member
              WHERE member.link_id = link.id
                AND NOT EXISTS (SELECT 1 FROM TargetStudents AS target WHERE target.link_id = link.id AND target.student_id = member.student_id)
            ) THEN N'INVALID_MEMBERS'
            WHEN (SELECT COUNT(*) FROM AudienceStudents AS member WHERE member.link_id = link.id)
               = (SELECT COUNT(*) FROM TargetStudents AS target WHERE target.link_id = link.id) THEN N'OK_EXACT'
            ELSE N'OK_SUBSET'
          END AS validation_status
        FROM RelevantLinks AS link
        LEFT JOIN dbo.Audience AS audience ON audience.id = link.audience_id
        ORDER BY link.series_id, link.comp_term_id, link.class_type_id;

        SELECT
          audience.id,
          audience.[Code],
          audience.[Name],
          audience.source_system,
          audience.timetable_id,
          (SELECT COUNT(DISTINCT link.plan_id) FROM dbo.AudiencePlan AS link WHERE link.audience_id = audience.id) AS plan_count,
          (SELECT COUNT(DISTINCT link.subplan_id) FROM dbo.AudienceSubplan AS link WHERE link.audience_id = audience.id) AS subplan_count,
          (SELECT COUNT(*) FROM dbo.AudienceMember AS member WHERE member.audience_id = audience.id) AS member_count
        FROM dbo.Audience AS audience
        WHERE NOT EXISTS (SELECT 1 FROM dbo.x_Series_Audience AS link WHERE link.audience_id = audience.id)
          AND NOT EXISTS (SELECT 1 FROM dbo.x_Series_PlanLoad AS link WHERE link.audience_id = audience.id)
          AND NOT EXISTS (SELECT 1 FROM dbo.AudiencePart AS part WHERE part.parent_audience_id = audience.id OR part.child_audience_id = audience.id)
        ORDER BY audience.id;
      `)

    const [sources, audiences, links, orphans] = result.recordsets
    const statusCounts = links.reduce((counts, row) => {
      counts[row.validation_status] = (counts[row.validation_status] || 0) + 1
      return counts
    }, {})
    const output = {
      context: allContexts ? 'all' : { timetableId, educPlanId },
      sources,
      audiences: summaryOnly ? undefined : audiences,
      audienceCount: audiences.length,
      linkStatusCounts: statusCounts,
      invalidLinks: links.filter((row) => !['OK_EXACT', 'OK_SUBSET'].includes(row.validation_status)),
      validLinks: summaryOnly ? undefined : links.filter((row) => ['OK_EXACT', 'OK_SUBSET'].includes(row.validation_status)),
      orphanAudiences: summaryOnly ? undefined : orphans,
      orphanAudienceCount: orphans.length
    }
    console.log(JSON.stringify(output, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
