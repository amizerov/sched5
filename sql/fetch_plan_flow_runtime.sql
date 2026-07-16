SET NOCOUNT ON;

;WITH MatchingAudiences AS
(
    SELECT
        a.id AS audience_id,
        a.subplan_id,
        a.subject_id,
        a.[Name] AS audience_name,
        a.updated_at
    FROM dbo.Audience AS a
    WHERE a.faculty_id = @nfirm
      AND a.timetable_id = @timetable_id
      AND a.educplan_id = @educ_plan_id
      AND a.year_enter = @year_enter
      AND a.num_term = @num_term
      AND ISNULL(a.is_active, 1) = 1
),
AudienceStudents AS
(
    SELECT ma.audience_id, am.student_id
    FROM MatchingAudiences AS ma
    INNER JOIN dbo.AudienceMember AS am
        ON am.audience_id = ma.audience_id
       AND (am.valid_from IS NULL OR am.valid_from <= SYSUTCDATETIME())
       AND (am.valid_to IS NULL OR am.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT ma.audience_id, childMember.student_id
    FROM MatchingAudiences AS ma
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = ma.audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
)
SELECT
    ma.audience_id,
    ma.subplan_id,
    ma.subject_id,
    ma.audience_name,
    ast.student_id
FROM MatchingAudiences AS ma
LEFT JOIN AudienceStudents AS ast
    ON ast.audience_id = ma.audience_id
ORDER BY ma.subplan_id, ma.subject_id, ma.updated_at DESC, ma.audience_id, ast.student_id;

;WITH RelevantPlanLoadLinks AS
(
    SELECT link.*
    FROM dbo.x_Series_PlanLoad AS link
    INNER JOIN dbo.Series AS linkedSeries
        ON linkedSeries.id = link.series_id
    WHERE linkedSeries.timetable_id = @timetable_id
      AND link.nfirm = @nfirm
      AND link.educ_plan_id = @educ_plan_id
      AND link.year_enter = @year_enter
      AND link.num_term = @num_term
),
LinkedAudienceStudents AS
(
    SELECT relevantLink.id AS link_id, member.student_id
    FROM RelevantPlanLoadLinks AS relevantLink
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = relevantLink.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT relevantLink.id AS link_id, childMember.student_id
    FROM RelevantPlanLoadLinks AS relevantLink
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = relevantLink.audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
),
ScheduleHours AS
(
    SELECT
        scheduleRow.series_id,
        CAST(SUM(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0) AS DECIMAL(10, 2)) AS actual_hours
    FROM dbo.Schedule AS scheduleRow
    INNER JOIN
    (
        SELECT DISTINCT series_id
        FROM RelevantPlanLoadLinks
    ) AS relevantSeries
        ON relevantSeries.series_id = scheduleRow.series_id
    GROUP BY scheduleRow.series_id
)
SELECT
    link.series_id,
    link.sub_plan_id,
    link.comp_term_id,
    link.subject_id,
    link.class_type_id,
    link.hours_per_week,
    link.weeks_count,
    link.audience_id,
    s.[Name] AS series_name,
    s.prepod_id,
    p.[Name] AS prepod_name,
    s.hoursLoad,
    ISNULL(scheduleHours.actual_hours, 0) AS actual_hours,
    s.subplan_id AS series_subplan_id,
    linkedStudent.student_id
FROM RelevantPlanLoadLinks AS link
INNER JOIN dbo.Series AS s
    ON s.id = link.series_id
LEFT JOIN dbo.Prepod AS p
    ON p.id = s.prepod_id
LEFT JOIN ScheduleHours AS scheduleHours
    ON scheduleHours.series_id = link.series_id
LEFT JOIN LinkedAudienceStudents AS linkedStudent
    ON linkedStudent.link_id = link.id
ORDER BY link.comp_term_id, link.class_type_id, link.series_id, linkedStudent.student_id;

SELECT
    plp.sub_plan_id,
    plp.comp_term_id,
    plp.subject_id,
    plp.class_type_id,
    plp.prepod_id,
    plp.prepod_name
FROM dbo.PlanLoadPrepod AS plp
WHERE plp.faculty_id = @nfirm
  AND plp.timetable_id = @timetable_id
  AND plp.educ_plan_id = @educ_plan_id
ORDER BY plp.comp_term_id, plp.class_type_id;

;WITH SeriesAudienceStudents AS
(
    SELECT xsa.series_id, am.student_id
    FROM dbo.x_Series_Audience AS xsa
    INNER JOIN dbo.AudienceMember AS am
        ON am.audience_id = xsa.audience_id
       AND (am.valid_from IS NULL OR am.valid_from <= SYSUTCDATETIME())
       AND (am.valid_to IS NULL OR am.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT xsa.series_id, childMember.student_id
    FROM dbo.x_Series_Audience AS xsa
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = xsa.audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
),
SeriesAudiences AS
(
    SELECT
        xsa.series_id,
        STUFF
        (
            (
                SELECT N', ' + a2.[Name]
                FROM dbo.x_Series_Audience AS xsa2
                INNER JOIN dbo.Audience AS a2 ON a2.id = xsa2.audience_id
                WHERE xsa2.series_id = xsa.series_id
                ORDER BY CASE WHEN xsa2.role_type = N'primary' THEN 0 ELSE 1 END, a2.[Name]
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            2,
            N''
        ) AS audience_names
    FROM dbo.x_Series_Audience AS xsa
    GROUP BY xsa.series_id
)
SELECT
    s.id AS series_id,
    s.[Name] AS series_name,
    s.subject_id,
    s.classType_id AS class_type_id,
    s.hoursLoad AS hours_per_week,
    s.weeks_count,
    s.prepod_id,
    p.[Name] AS prepod_name,
    COUNT(DISTINCT sas.student_id) AS student_count,
    sa.audience_names
FROM dbo.Series AS s
LEFT JOIN dbo.Prepod AS p ON p.id = s.prepod_id
LEFT JOIN SeriesAudienceStudents AS sas ON sas.series_id = s.id
LEFT JOIN SeriesAudiences AS sa ON sa.series_id = s.id
WHERE s.timetable_id = @timetable_id
  AND s.educplan_id = @educ_plan_id
  AND s.educ_year_start = @academic_year_start
  AND s.kurs = @kurs
  AND EXISTS
  (
      SELECT 1
      FROM dbo.x_Series_PlanLoad AS contextLink
      WHERE contextLink.series_id = s.id
        AND contextLink.nfirm = @nfirm
        AND contextLink.educ_plan_id = @educ_plan_id
        AND contextLink.year_enter = @year_enter
        AND contextLink.num_term = @num_term
  )
GROUP BY
    s.id, s.[Name], s.subject_id, s.classType_id, s.hoursLoad,
    s.weeks_count, s.prepod_id, p.[Name], sa.audience_names
ORDER BY s.subject_id, s.classType_id, s.id;
