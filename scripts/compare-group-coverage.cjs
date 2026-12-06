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
  requestTimeout: 180000,
  options: { encrypt: false, trustServerCertificate: true, useUTC: false }
}

const comparisonSql = `
SET NOCOUNT ON;

IF OBJECT_ID('tempdb..#Scope') IS NOT NULL DROP TABLE #Scope;
IF OBJECT_ID('tempdb..#SeriesHours') IS NOT NULL DROP TABLE #SeriesHours;
IF OBJECT_ID('tempdb..#AudienceLinks') IS NOT NULL DROP TABLE #AudienceLinks;

SELECT DISTINCT
    pl.id AS load_id,
    pl.nfirm AS faculty_id,
    t.[name] AS timetable_name,
    t.id AS timetable_id,
    t.academic_year,
    t.period_name,
    t.status AS timetable_status,
    t.is_working,
    t.created_at AS timetable_created_at,
    pl.educ_plan_id AS educplan_id,
    pl.sub_plan_id,
    pl.comp_term_id,
    pl.subject_id,
    pl.class_type_id,
    pl.year_enter,
    pl.num_term,
    pl.hours_per_week,
    pl.weeks_count,
    sn.Full_Subject_Name AS discipline,
    CASE pl.class_type_id
      WHEN 1 THEN N'Лекция'
      WHEN 2 THEN N'Семинар'
      WHEN 3 THEN N'Лабораторная'
      WHEN 4 THEN N'Практика'
      ELSE N'Неизвестный вид'
    END AS class_type_name
INTO #Scope
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS seriesRow ON seriesRow.id = pl.series_id
INNER JOIN dbo.Timetable AS t ON t.id = seriesRow.timetable_id
LEFT JOIN NewStud.dbo.Subject_Name AS sn
  ON sn.NFirm = pl.nfirm AND sn.PrK_Subject_Name = pl.subject_id
WHERE pl.nfirm IN (2, 3, 5)
  AND (
    t.created_at >= CONVERT(datetime, '2026-12-01', 120)
    OR (t.id IN (2211, 2216))
  );

CREATE UNIQUE CLUSTERED INDEX IX_Scope ON #Scope(load_id);

SELECT COUNT(*) AS scope_count, COUNT(DISTINCT faculty_id) AS faculty_count,
  MIN(load_id) AS first_load_id, MAX(load_id) AS last_load_id,
  (SELECT COUNT(*) FROM #Scope AS s INNER JOIN NewStud.dbo.Sub_Plan AS sp
    ON sp.NFirm = s.faculty_id AND sp.PrK_Sub_Plan = s.sub_plan_id
    AND ISNULL(sp.IsExt, 0) <> 55) AS with_subplan,
  (SELECT COUNT(*) FROM #Scope AS s INNER JOIN NewStud.dbo.Sub_Plan AS sp
    ON sp.NFirm = s.faculty_id AND sp.PrK_Sub_Plan = s.sub_plan_id
    AND ISNULL(sp.IsExt, 0) <> 55
    INNER JOIN NewStud.dbo.Plan_Year_Enter AS pye
    ON pye.NFirm = s.faculty_id AND pye.FK_Plan = s.educplan_id AND pye.Year_Enter = s.year_enter) AS with_plan_year,
  (SELECT COUNT(*) FROM #Scope AS s INNER JOIN NewStud.dbo.Plan_Year_Enter AS pye
    ON pye.NFirm = s.faculty_id AND pye.FK_Plan = s.educplan_id) AS with_plan_any_year,
  (SELECT MIN(s.faculty_id) FROM #Scope AS s) AS sample_faculty_id,
  (SELECT MIN(s.educplan_id) FROM #Scope AS s) AS sample_educplan_id,
  (SELECT MIN(s.year_enter) FROM #Scope AS s) AS sample_year_enter,
  (SELECT COUNT(*) FROM NewStud.dbo.Educ_Plan) AS newstud_plan_count,
  (SELECT COUNT(*) FROM NewStud.dbo.Plan_Year_Enter) AS newstud_plan_year_count
FROM #Scope;

SELECT
    scheduleRow.series_id,
    CAST(SUM(COALESCE(seriesSlot.academic_hours, CASE
      WHEN ABS(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt)
          - ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0) * 45) <= 5
      THEN ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0)
      ELSE DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0
    END)) AS decimal(10, 2)) AS actual_hours
INTO #SeriesHours
FROM dbo.Schedule AS scheduleRow
INNER JOIN (SELECT DISTINCT series_id FROM dbo.x_Series_PlanLoad WHERE id IN (SELECT load_id FROM #Scope)) AS relevant
  ON relevant.series_id = scheduleRow.series_id
LEFT JOIN dbo.SeriesSlot AS seriesSlot ON seriesSlot.id = scheduleRow.series_slot_id
WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
GROUP BY scheduleRow.series_id;

CREATE UNIQUE CLUSTERED INDEX IX_SeriesHours ON #SeriesHours(series_id);

SELECT DISTINCT
    scope.load_id,
    scope.faculty_id,
    scope.timetable_id,
    scope.educplan_id,
    scope.sub_plan_id,
    scope.comp_term_id,
    scope.subject_id,
    scope.class_type_id,
    pl.series_id,
    COALESCE(seriesAudience.audience_id, pl.audience_id) AS audience_id
INTO #AudienceLinks
FROM #Scope AS scope
INNER JOIN dbo.x_Series_PlanLoad AS pl ON pl.id = scope.load_id
LEFT JOIN dbo.x_Series_Audience AS seriesAudience ON seriesAudience.series_id = pl.series_id
WHERE COALESCE(seriesAudience.audience_id, pl.audience_id) IS NOT NULL;

CREATE UNIQUE CLUSTERED INDEX IX_AudienceLinks ON #AudienceLinks(load_id, series_id, audience_id);

SELECT
    scope.load_id, scope.faculty_id, scope.timetable_id, scope.timetable_name,
    scope.academic_year, scope.period_name, scope.educplan_id, scope.sub_plan_id,
    scope.comp_term_id, scope.subject_id, scope.class_type_id, scope.year_enter,
    scope.num_term, scope.hours_per_week, scope.weeks_count,
    scope.discipline, scope.class_type_name,
    sp.Sub_Plan_Num AS sub_plan_num,
    sp.Sub_Plan_Name AS sub_plan_name,
    gs.PrK_Group_Stud AS group_id,
    gs.Owner AS group_owner,
    LTRIM(RTRIM(gs.Group_Name)) AS group_name,
    en.PrK_Entrant AS student_id
FROM #Scope AS scope
INNER JOIN NewStud.dbo.Sub_Plan AS sp
  ON sp.NFirm = scope.faculty_id
 AND sp.PrK_Sub_Plan = scope.sub_plan_id
 AND ISNULL(sp.IsExt, 0) <> 55
INNER JOIN NewStud.dbo.Plan_Year_Enter AS pye
  ON pye.NFirm = scope.faculty_id
 AND pye.FK_Plan = scope.educplan_id
 AND pye.Year_Enter = scope.year_enter
INNER JOIN NewStud.dbo.Group_Stud AS gs
  ON gs.NFirm = pye.NFirm
 AND gs.FK_Plan_Year = pye.PrK_Plan_Year
LEFT JOIN NewStud.dbo.Entrant AS en
  ON en.NFirm = gs.NFirm
 AND en.FK_Group_Stud = gs.PrK_Group_Stud
 AND en.Owner_Group = gs.Owner
LEFT JOIN
(
  SELECT s.NFirm, s.FK_Entrant
  FROM
  (
    SELECT statusRow.NFirm, statusRow.FK_Entrant, statusRow.FK_Status_Type,
      ROW_NUMBER() OVER (PARTITION BY statusRow.NFirm, statusRow.FK_Entrant
        ORDER BY statusRow.Status_Date DESC, statusRow.PrK_Status DESC) AS rn
    FROM NewStud.dbo.Status AS statusRow
  ) AS s
  WHERE s.rn = 1 AND s.FK_Status_Type IN (1, 2, 3, 4, 5, 9)
) AS activeEntrant
  ON activeEntrant.NFirm = en.NFirm AND activeEntrant.FK_Entrant = en.PrK_Entrant
WHERE sp.Sub_Plan_Num = 0
   OR gs.FK_Sub_Plan = sp.PrK_Sub_Plan
   OR EXISTS
   (
     SELECT 1 FROM NewStud.dbo.Entrant_Subplan AS entrantSubPlan
     WHERE entrantSubPlan.NFirm = scope.faculty_id
       AND entrantSubPlan.FK_Entrant = en.PrK_Entrant
       AND entrantSubPlan.FK_Sub_Plan = scope.sub_plan_id
   );

SELECT
    link.load_id, link.series_id, link.audience_id,
    audience.[Name] AS audience_name, audience.AudienceType AS audience_type,
    ISNULL(seriesHours.actual_hours, 0) AS actual_hours,
    ag.group_id, ag.group_owner,
    LTRIM(RTRIM(gs.Group_Name)) AS group_name,
    CAST(NULL AS int) AS subgroup_id
FROM #AudienceLinks AS link
INNER JOIN dbo.Audience AS audience ON audience.id = link.audience_id
INNER JOIN dbo.AudienceGroup AS ag ON ag.audience_id = link.audience_id
LEFT JOIN NewStud.dbo.Group_Stud AS gs
  ON gs.NFirm = ag.nfirm AND gs.PrK_Group_Stud = ag.group_id AND gs.Owner = ag.group_owner
LEFT JOIN #SeriesHours AS seriesHours ON seriesHours.series_id = link.series_id

UNION ALL

SELECT
    link.load_id, link.series_id, link.audience_id,
    parentAudience.[Name], parentAudience.AudienceType,
    ISNULL(seriesHours.actual_hours, 0), childGroup.group_id, childGroup.group_owner,
    LTRIM(RTRIM(gs.Group_Name)), CAST(part.child_audience_id AS int)
FROM #AudienceLinks AS link
INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = link.audience_id
INNER JOIN dbo.Audience AS parentAudience ON parentAudience.id = link.audience_id
INNER JOIN dbo.AudienceGroup AS childGroup ON childGroup.audience_id = part.child_audience_id
LEFT JOIN NewStud.dbo.Group_Stud AS gs
  ON gs.NFirm = childGroup.nfirm AND gs.PrK_Group_Stud = childGroup.group_id AND gs.Owner = childGroup.group_owner
LEFT JOIN #SeriesHours AS seriesHours ON seriesHours.series_id = link.series_id;

SELECT DISTINCT
    link.load_id, link.series_id, link.audience_id,
    member.student_id,
    ISNULL(audience.expected_count, 0) AS audience_expected_count,
    ISNULL(memberCounts.actual_member_count, 0) AS actual_member_count,
    CASE
      WHEN ISNULL(memberCounts.actual_member_count, 0) > 0 THEN memberCounts.actual_member_count
      WHEN ISNULL(audience.expected_count, 0) > 0 THEN audience.expected_count
      WHEN ISNULL(childExpected.expected_count, 0) > 0 THEN childExpected.expected_count
      ELSE 0
    END AS effective_member_count,
    ISNULL(seriesHours.actual_hours, 0) AS actual_hours
FROM #AudienceLinks AS link
INNER JOIN dbo.Audience AS audience ON audience.id = link.audience_id
LEFT JOIN dbo.AudienceMember AS member
  ON member.audience_id = link.audience_id
 AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
 AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())
LEFT JOIN
(
  SELECT audience_id, COUNT(DISTINCT student_id) AS actual_member_count
  FROM dbo.AudienceMember
  WHERE (valid_from IS NULL OR valid_from <= SYSUTCDATETIME())
    AND (valid_to IS NULL OR valid_to >= SYSUTCDATETIME())
  GROUP BY audience_id
) AS memberCounts ON memberCounts.audience_id = link.audience_id
OUTER APPLY
(
  SELECT SUM(ISNULL(childAudience.expected_count, 0)) AS expected_count
  FROM dbo.AudiencePart AS part
  INNER JOIN dbo.Audience AS childAudience
    ON childAudience.id = part.child_audience_id
   AND childAudience.AudienceType = N'group'
   AND ISNULL(childAudience.is_active, 1) = 1
  WHERE part.parent_audience_id = link.audience_id
) AS childExpected
LEFT JOIN #SeriesHours AS seriesHours ON seriesHours.series_id = link.series_id

UNION ALL

SELECT DISTINCT
    link.load_id, link.series_id, link.audience_id,
    childMember.student_id, ISNULL(audience.expected_count, 0),
    ISNULL(memberCounts.actual_member_count, 0),
    CASE
      WHEN ISNULL(memberCounts.actual_member_count, 0) > 0 THEN memberCounts.actual_member_count
      WHEN ISNULL(audience.expected_count, 0) > 0 THEN audience.expected_count
      WHEN ISNULL(childExpected.expected_count, 0) > 0 THEN childExpected.expected_count
      ELSE 0
    END,
    ISNULL(seriesHours.actual_hours, 0)
FROM #AudienceLinks AS link
INNER JOIN dbo.Audience AS audience ON audience.id = link.audience_id
INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = link.audience_id
INNER JOIN dbo.AudienceMember AS childMember
  ON childMember.audience_id = part.child_audience_id
 AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
 AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
LEFT JOIN
(
  SELECT audience_id, COUNT(DISTINCT student_id) AS actual_member_count
  FROM dbo.AudienceMember
  WHERE (valid_from IS NULL OR valid_from <= SYSUTCDATETIME())
    AND (valid_to IS NULL OR valid_to >= SYSUTCDATETIME())
  GROUP BY audience_id
) AS memberCounts ON memberCounts.audience_id = link.audience_id
OUTER APPLY
(
  SELECT SUM(ISNULL(childAudience.expected_count, 0)) AS expected_count
  FROM dbo.AudiencePart AS childPart
  INNER JOIN dbo.Audience AS childAudience
    ON childAudience.id = childPart.child_audience_id
   AND childAudience.AudienceType = N'group'
   AND ISNULL(childAudience.is_active, 1) = 1
  WHERE childPart.parent_audience_id = link.audience_id
) AS childExpected
LEFT JOIN #SeriesHours AS seriesHours ON seriesHours.series_id = link.series_id;

SELECT
  pl.id AS plan_load_id, pl.series_id, pl.nfirm AS faculty_id,
  t.id AS timetable_id, t.[name] AS timetable_name,
  t.academic_year, t.period_name, pl.educ_plan_id, pl.sub_plan_id,
  pl.comp_term_id, pl.subject_id, pl.class_type_id,
  pl.hours_per_week, pl.weeks_count, pl.audience_id AS plan_load_audience_id,
  s.[Name] AS series_name, sn.Full_Subject_Name AS discipline,
  CASE pl.class_type_id WHEN 1 THEN N'Лекция' WHEN 2 THEN N'Семинар'
    WHEN 3 THEN N'Лабораторная' WHEN 4 THEN N'Практика' ELSE N'Неизвестный вид' END AS class_type_name,
  COUNT(DISTINCT xsa.audience_id) AS series_audience_count,
  STUFF((SELECT N'; ' + CONVERT(nvarchar(20), a2.id) + N' ' + a2.[Name]
    FROM dbo.x_Series_Audience AS x2
    INNER JOIN dbo.Audience AS a2 ON a2.id = x2.audience_id
    WHERE x2.series_id = pl.series_id
    ORDER BY a2.id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS audiences,
  STUFF((SELECT DISTINCT N'; ' + CONVERT(nvarchar(30), COALESCE(ag.group_id, childAg.group_id))
    FROM dbo.x_Series_Audience AS x3
    LEFT JOIN dbo.AudienceGroup AS ag ON ag.audience_id = x3.audience_id
    LEFT JOIN dbo.AudiencePart AS ap ON ap.parent_audience_id = x3.audience_id
    LEFT JOIN dbo.AudienceGroup AS childAg ON childAg.audience_id = ap.child_audience_id
    WHERE x3.series_id = pl.series_id FOR XML PATH(''), TYPE).value('.', 'nvarchar(max)'), 1, 2, N'') AS groups,
  CASE WHEN COUNT(DISTINCT CASE WHEN xsa.audience_id <> pl.audience_id THEN xsa.audience_id END) > 0
    THEN N'Серия связана с несколькими составами, не совпадающими с составом нагрузки'
    WHEN pl.audience_id IS NULL AND COUNT(DISTINCT xsa.audience_id) > 1
    THEN N'У нагрузки нет состава, а серия связана с несколькими составами'
    ELSE N'Неоднозначность не определена' END AS ambiguity_reason
FROM dbo.x_Series_PlanLoad AS pl
INNER JOIN dbo.Series AS s ON s.id = pl.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
LEFT JOIN NewStud.dbo.Subject_Name AS sn ON sn.NFirm = pl.nfirm AND sn.PrK_Subject_Name = pl.subject_id
LEFT JOIN dbo.x_Series_Audience AS xsa ON xsa.series_id = pl.series_id
WHERE pl.id IN
(
  SELECT plan_load_id FROM
  (
    SELECT pl2.id AS plan_load_id,
      COUNT(DISTINCT CASE WHEN xa2.audience_id <> pl2.audience_id THEN xa2.audience_id END) AS mismatch_count,
      COUNT(DISTINCT xa2.audience_id) AS audience_count
    FROM dbo.x_Series_PlanLoad AS pl2
    LEFT JOIN dbo.x_Series_Audience AS xa2 ON xa2.series_id = pl2.series_id
    GROUP BY pl2.id, pl2.audience_id
    HAVING COUNT(DISTINCT CASE WHEN xa2.audience_id <> pl2.audience_id THEN xa2.audience_id END) > 0
       OR (pl2.audience_id IS NULL AND COUNT(DISTINCT xa2.audience_id) > 1)
  ) AS ambiguous
)
GROUP BY pl.id, pl.series_id, pl.nfirm, t.id, t.[name], t.academic_year, t.period_name,
  pl.educ_plan_id, pl.sub_plan_id, pl.comp_term_id, pl.subject_id, pl.class_type_id,
  pl.hours_per_week, pl.weeks_count, pl.audience_id, s.[Name], sn.Full_Subject_Name;

SELECT
  t.id AS timetable_id, t.facultet_id AS faculty_id, t.[name] AS timetable_name,
  t.academic_year, t.period_name, t.created_at, t.status, t.is_working,
  COUNT(DISTINCT seriesRow.id) AS series_count,
  COUNT(DISTINCT pl.id) AS plan_load_count
FROM dbo.Timetable AS t
LEFT JOIN dbo.Series AS seriesRow ON seriesRow.timetable_id = t.id
LEFT JOIN dbo.x_Series_PlanLoad AS pl ON pl.series_id = seriesRow.id
WHERE t.facultet_id IN (2, 3, 5)
  AND t.created_at < CONVERT(datetime, '2026-12-01', 120)
  AND t.id NOT IN (2211, 2216)
GROUP BY t.id, t.facultet_id, t.[name], t.academic_year, t.period_name,
  t.created_at, t.status, t.is_working
ORDER BY t.facultet_id, t.created_at, t.id;

DROP TABLE #AudienceLinks;
DROP TABLE #SeriesHours;
DROP TABLE #Scope;
`

function number(value) {
  const result = Number(value)
  return Number.isFinite(result) ? result : 0
}

function key(...values) {
  return values.map((value) => value == null ? '' : String(value)).join('|')
}

function oldCoverage(requiredHours, studentIds, contributionRows) {
  const target = new Set(studentIds.filter((id) => number(id) > 0).map((id) => Math.trunc(number(id))))
  const hoursByStudent = new Map()
  const manualByContribution = new Set()
  let manualCovered = 0
  let manualFulfilled = 0
  for (const row of contributionRows) {
    const hours = Math.max(0, number(row.actual_hours))
    if (hours <= 0) continue
    const studentId = number(row.student_id)
    if (studentId > 0 && target.has(Math.trunc(studentId))) {
      const id = Math.trunc(studentId)
      hoursByStudent.set(id, (hoursByStudent.get(id) || 0) + hours)
    }
    const contributionKey = key(row.load_id, row.series_id, row.audience_id)
    if (!manualByContribution.has(contributionKey)) {
      manualByContribution.add(contributionKey)
      const actual = Math.max(0, Math.trunc(number(row.actual_member_count)))
      const effective = Math.max(0, Math.trunc(number(row.effective_member_count)))
      const manualCount = Math.max(0, effective - actual)
      manualCovered += manualCount * hours
      manualFulfilled += manualCount * Math.min(requiredHours, hours)
    }
  }
  const covered = [...hoursByStudent.values()].reduce((sum, value) => sum + value, manualCovered)
  const fulfilled = [...hoursByStudent.values()].reduce((sum, value) => sum + Math.min(requiredHours, value), manualFulfilled)
  const planned = requiredHours * target.size
  return {
    plannedStudentHours: planned,
    coveredStudentHours: covered,
    coveragePercent: planned > 0 ? Math.round((covered / planned) * 100) : null,
    fulfilledStudentHours: fulfilled,
    fulfillmentPercent: planned > 0 ? Math.min(100, Math.max(0, Math.round((fulfilled / planned) * 100))) : null
  }
}

async function loadGroupCalculator() {
  try {
    return (await import('../lib/group-load-coverage.ts')).calculateGroupLoadCoverage
  } catch (error) {
    throw new Error('Не удалось загрузить lib/group-load-coverage.ts. Запускайте скрипт через `node --import tsx scripts/compare-group-coverage.cjs`. ' + error.message)
  }
}

function facultyName(id) {
  return ({ 2: 'ВМК', 3: 'Физический факультет', 5: 'Биологический факультет' })[id] || `Факультет ${id}`
}

function md(value) {
  return String(value == null || value === '' ? '—' : value).replaceAll('|', '\\|').replaceAll('\n', ' ')
}

async function main() {
  const calculateGroupLoadCoverage = await loadGroupCalculator()
  const pool = await new sql.ConnectionPool(config).connect()
  try {
    const result = await pool.request().query(comparisonSql)
    const [scopeRows, targetRows, groupRows, oldRows, ambiguityRows, experimentalRows] = result.recordsets
    const targets = new Map()
    for (const row of targetRows) {
      const loadKey = String(row.load_id)
      const item = targets.get(loadKey) || { row, groups: new Map(), students: new Set() }
      const groupKey = key(row.group_owner, row.group_id)
      const group = item.groups.get(groupKey) || { id: number(row.group_id), name: row.group_name || `Группа ${row.group_id}` }
      item.groups.set(groupKey, group)
      if (number(row.student_id) > 0) item.students.add(Math.trunc(number(row.student_id)))
      targets.set(loadKey, item)
    }

    const groupsByLoad = new Map()
    for (const row of groupRows) {
      const list = groupsByLoad.get(String(row.load_id)) || []
      list.push(row)
      groupsByLoad.set(String(row.load_id), list)
    }
    const oldByLoad = new Map()
    for (const row of oldRows) {
      const list = oldByLoad.get(String(row.load_id)) || []
      list.push(row)
      oldByLoad.set(String(row.load_id), list)
    }

    const lines = [
      '# Сравнение покрытия учебной нагрузки', '',
      'Режим: read-only. Источник: `msu_sched`. Основная выборка — расписания, созданные с 2026-12-01; отдельно проверяются доверенные расписания `Timetable #2211` и `#2216`. Поля `status`, `is_working` и дата создания сохранены в исходной выборке.', '',
      'Новый расчёт использует `lib/group-load-coverage.ts`; старый воспроизводит student-hours из `lib/loadCoverage.ts` и `sql/fetch_plan_flow_coverage.sql`.', '',
      '## Сводка', '',
      '| Факультет | Нагрузок | Расхождений | Старое > 100% | Неоднозначные |',
      '|---|---:|---:|---:|---:|'
    ]
    const details = []
    const summary = new Map()
    for (const [loadKey, target] of targets) {
      const row = target.row
      const requiredHours = Math.max(0, number(row.hours_per_week) * Math.max(0, Math.trunc(number(row.weeks_count))))
      if (requiredHours <= 0) continue
      const old = oldCoverage(requiredHours, [...target.students], oldByLoad.get(loadKey) || [])
      const contributions = []
      for (const contribution of groupsByLoad.get(loadKey) || []) {
        if (number(contribution.group_id) <= 0 || number(contribution.series_id) <= 0) continue
        contributions.push({
          lessonId: number(contribution.series_id),
          groupId: number(contribution.group_id),
          subgroupId: contribution.subgroup_id == null ? null : number(contribution.subgroup_id),
          academicHours: number(contribution.actual_hours)
        })
      }
      const newer = calculateGroupLoadCoverage({
        targets: [...target.groups.values()].map((group) => ({ groupId: group.id, requiredHours })),
        contributions
      })
      const hasGroupContributions = contributions.length > 0
      const algorithm = hasGroupContributions ? 'group-based' : 'legacy'
      const newPercent = newer.completionPercent
      const difference = old.coveragePercent == null || newPercent == null ? null : newPercent - old.coveragePercent
      const faculty = facultyName(number(row.faculty_id))
      const bucket = summary.get(faculty) || { loads: 0, differences: 0, oldOver100: 0, ambiguous: 0 }
      bucket.loads += 1
      if (difference !== 0) bucket.differences += 1
      if (old.coveragePercent != null && old.coveragePercent > 100) bucket.oldOver100 += 1
      summary.set(faculty, bucket)
      const fullyCovered = newer.groups.filter((group) => group.status === 'covered').map((group) => target.groups.values().find((item) => item.id === group.groupId)?.name || group.groupId)
      const uncovered = newer.groups.filter((group) => group.status !== 'covered').map((group) => target.groups.values().find((item) => item.id === group.groupId)?.name || group.groupId)
      const reason = difference === 0
        ? 'Расчёты совпадают.'
        : (groupsByLoad.get(loadKey) || []).length === 0
          ? 'Ошибка исходных данных: у связанных с серией составов нет разрешимых строк AudienceGroup с group_id; новый алгоритм не подменяет отсутствующую связь именем или численностью студентов.'
        : old.coveragePercent > 100
          ? 'Старый расчёт суммирует часы по студентам сверх норматива; новый ограничивает покрытие каждой группы нормативом и не переносит избыток одной группы на другую.'
          : target.students.size === 0
            ? 'Нет персонального состава студентов; новый расчёт использует целевые группы и expected_count/групповые связи.'
            : 'Различие связано с групповой агрегацией, несколькими аудиториями/нагрузками или различием состава студентов и академических групп.'
      details.push({ faculty, row, target, requiredHours, old, newer, difference, fullyCovered, uncovered, reason, algorithm })
    }

    for (const [faculty, data] of summary) {
      const ambiguous = ambiguityRows.filter((row) => facultyName(number(row.faculty_id)) === faculty).length
      lines.push(`| ${faculty} | ${data.loads} | ${data.differences} | ${data.oldOver100} | ${ambiguous} |`)
    }
    lines.push('', '## Сравнительная таблица', '', '| Факультет | Расписание | Дисциплина | Вид занятия | Группа/поток | Плановая нагрузка | Старое покрытие | Новое покрытие | Алгоритм | Причина | Разница |', '|---|---|---|---|---|---:|---:|---:|---|---|---:|')
    for (const item of details) {
      const groupNames = [...item.target.groups.values()].map((group) => group.name).join(', ')
      lines.push(`| ${md(item.faculty)} | ${md(item.row.timetable_name)} (#${item.row.timetable_id}) | ${md(item.row.discipline)} | ${md(item.row.class_type_name)} | ${md(groupNames)} | ${item.requiredHours} ч / ${item.target.groups.size} групп / ${item.target.students.size} студ. | ${item.old.coveragePercent == null ? '—' : item.old.coveragePercent + '%'} | ${item.newer.completionPercent == null ? '—' : item.newer.completionPercent + '%'} | ${item.algorithm} | ${md(item.reason)} | ${item.difference == null ? '—' : (item.difference > 0 ? '+' : '') + item.difference + ' п.п.'} |`)
    }
    lines.push('', '## Метрики нового расчёта', '', '| Нагрузка | Плановые часы | Фактические часы | Зачтено | Избыток | Недостача | Фактическое покрытие | Выполнение плана | Полностью покрытые группы | Непокрытые группы |', '|---:|---:|---:|---:|---:|---:|---:|---:|---|---|')
    for (const item of details) {
      const metric = item.newer
      lines.push(`| ${item.row.load_id} | ${metric.plannedHours ?? '—'} | ${metric.actualHours ?? '—'} | ${metric.coveredHours ?? '—'} | ${metric.excessHours ?? '—'} | ${metric.missingHours ?? '—'} | ${metric.actualCoveragePercent == null ? '—' : metric.actualCoveragePercent + '%'} | ${metric.completionPercent == null ? '—' : metric.completionPercent + '%'} | ${md(item.fullyCovered.join(', '))} | ${md(item.uncovered.join(', '))} |`)
    }
    lines.push('', '## Состояние групп по новому расчёту', '')
    for (const item of details.filter((item) => item.difference !== 0).slice(0, 200)) {
      lines.push(`- ${item.faculty}, нагрузка #${item.row.load_id}, серия/расписание ${item.row.timetable_name}: полностью покрыты — ${item.fullyCovered.join(', ') || 'нет'}; непокрыты или частично покрыты — ${item.uncovered.join(', ') || 'нет'}; недостающие часы — ${number(item.newer.missingHours)}; избыточные часы — ${number(item.newer.excessHours)}; фактическое покрытие — ${item.newer.actualCoveragePercent == null ? '—' : item.newer.actualCoveragePercent + '%'}; выполнение плана — ${item.newer.completionPercent == null ? '—' : item.newer.completionPercent + '%'}.`)
    }
    lines.push('', '## ВМК #2211: случаи старого покрытия выше 100%', '', 'Старый процент считается как `coveredStudentHours / plannedStudentHours × 100`. В `coveredStudentHours` часы всех связанных серий суммируются по каждому студенту без ограничения планом; поэтому несколько серий одной нагрузки дают реальное распределённое превышение фактических часов, а не процент выполнения плана.', '', '| Нагрузка | Норматив | Плановые student-hours | Фактические student-hours | Старое покрытие | Ограниченное выполнение | Серии и часы |')
    lines.push('|---:|---:|---:|---:|---:|---:|---|')
    for (const item of details.filter((item) => Number(item.row.timetable_id) === 2211 && item.old.coveragePercent > 100)) {
      const series = new Map()
      for (const source of oldByLoad.get(String(item.row.load_id)) || []) {
        const seriesId = number(source.series_id)
        const hours = number(source.actual_hours)
        if (seriesId > 0) series.set(seriesId, Math.max(series.get(seriesId) || 0, hours))
      }
      const seriesLabel = [...series.entries()].map(([seriesId, hours]) => `#${seriesId}: ${hours} ч`).join('; ')
      lines.push(`| ${item.row.load_id} | ${item.requiredHours} ч | ${item.old.plannedStudentHours} | ${item.old.coveredStudentHours} | ${item.old.coveragePercent}% | ${item.old.fulfillmentPercent}% | ${md(seriesLabel)} |`)
    }
    lines.push('', '## 29 неоднозначных связей', '', '| Нагрузка | Серия | Факультет | Расписание | Дисциплина | Вид занятия | Составы серии | Группы | Причина |', '|---:|---:|---|---|---|---|---|---|---|')
    for (const row of ambiguityRows) {
      lines.push(`| ${row.plan_load_id} | ${row.series_id} (${md(row.series_name)}) | ${md(facultyName(number(row.faculty_id)))} | ${md(row.timetable_name)} (#${row.timetable_id}) | ${md(row.discipline)} | ${md(row.class_type_name)} | ${md(row.audiences)} | ${md(row.groups)} | ${md(row.ambiguity_reason)} |`)
    }
    lines.push('', '## Экспериментальные расписания для последующей очистки', '', 'Список сформирован только диагностическим `SELECT`. Никакие записи не удалялись и не изменялись.', '', '| Факультет | Расписание | Учебный год | Период | Создано | Статус | Рабочее | Серий | Нагрузок |', '|---|---|---|---|---|---:|---:|---:|---:|')
    for (const row of experimentalRows) {
      lines.push(`| ${md(facultyName(number(row.faculty_id)))} | ${md(row.timetable_name)} (#${row.timetable_id}) | ${md(row.academic_year)} | ${md(row.period_name)} | ${md(row.created_at)} | ${md(row.status)} | ${row.is_working ? 'да' : 'нет'} | ${row.series_count} | ${row.plan_load_count} |`)
    }
    lines.push('', '## Интерпретация', '', '- Ошибочным кандидатом считается старое покрытие выше 100% либо расхождение, вызванное повторным учётом одной серии/состава.', '- Допустимыми являются расхождения из-за пустых персональных составов при наличии групповой цели и `expected_count`, а также из-за ограничения покрытия каждой группы нормативом.', '- Неоднозначные связи нельзя автоматически использовать как доказательство покрытия: сначала нужна явная привязка нагрузки к составу или отдельное правило для многосоставных серий.', '', 'Во время запуска выполнялись только `SELECT`. Данные БД, виртуальные составы и действующий калькулятор не изменялись.')
    const output = lines.join('\n') + '\n'
    const reportPath = path.join(process.cwd(), 'docs', 'reports', 'group-coverage-comparison-2026-12-05.md')
    fs.writeFileSync(reportPath, output, 'utf8')
    process.stdout.write(JSON.stringify({ reportPath, scope: scopeRows[0], loadCount: details.length, targetRowCount: targetRows.length, groupRowCount: groupRows.length, oldRowCount: oldRows.length, ambiguityCount: ambiguityRows.length, experimentalTimetableCount: experimentalRows.length, summary: [...summary.entries()] }, null, 2))
  } finally {
    await pool.close()
  }
}

main().catch((error) => {
  process.stderr.write(`group coverage comparison failed: ${error.message}\n`)
  process.exitCode = 1
})
