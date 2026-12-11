/*
  Облегчённый runtime-запрос для процентов покрытия в списке учебных планов.
  Он не загружает преподавателей, названия составов, группы и список слотов;
  из SeriesSlot читается только сохранённая нагрузка занятия.
*/
DECLARE @timetable_id int = 2204;
DECLARE @nfirm int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2025;
DECLARE @num_term int = 1;

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

SELECT DISTINCT
    planLoad.id AS link_id,
    planLoad.series_id,
    planLoad.comp_term_id,
    planLoad.class_type_id,
    COALESCE(seriesAudience.audience_id, planLoad.audience_id) AS audience_id
INTO #CoverageLinks
FROM dbo.x_Series_PlanLoad AS planLoad
INNER JOIN dbo.Series AS seriesRow
    ON seriesRow.id = planLoad.series_id
LEFT JOIN dbo.x_Series_Audience AS seriesAudience
    ON seriesAudience.series_id = planLoad.series_id
WHERE seriesRow.timetable_id = @timetable_id
  AND planLoad.nfirm = @nfirm
  AND planLoad.educ_plan_id = @educ_plan_id
  AND planLoad.year_enter = @year_enter
  AND planLoad.num_term = @num_term;

CREATE CLUSTERED INDEX IX_CoverageLinks_Load
    ON #CoverageLinks(comp_term_id, class_type_id, series_id, audience_id);

SELECT
    scheduleRow.series_id,
    CAST(SUM(COALESCE(seriesSlot.academic_hours, CASE
        WHEN ABS(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt)
            - ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0) * 45) <= 5
        THEN ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0)
        ELSE DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0
    END)) AS decimal(10, 2)) AS actual_hours
INTO #CoverageSeriesHours
FROM dbo.Schedule AS scheduleRow
INNER JOIN
(
    SELECT DISTINCT series_id
    FROM #CoverageLinks
) AS relevantSeries
    ON relevantSeries.series_id = scheduleRow.series_id
LEFT JOIN dbo.SeriesSlot AS seriesSlot
    ON seriesSlot.id = scheduleRow.series_slot_id
WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
GROUP BY scheduleRow.series_id;

CREATE UNIQUE CLUSTERED INDEX IX_CoverageSeriesHours
    ON #CoverageSeriesHours(series_id);

SELECT DISTINCT
    sourceRow.link_id,
    sourceRow.audience_id,
    sourceRow.student_id
INTO #CoverageStudents
FROM
(
    SELECT
        coverageLink.link_id,
        coverageLink.audience_id,
        member.student_id
    FROM #CoverageLinks AS coverageLink
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = coverageLink.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION ALL

    SELECT
        coverageLink.link_id,
        coverageLink.audience_id,
        childMember.student_id
    FROM #CoverageLinks AS coverageLink
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = coverageLink.audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
) AS sourceRow;

CREATE UNIQUE CLUSTERED INDEX IX_CoverageStudents
    ON #CoverageStudents(link_id, audience_id, student_id);

SELECT
    coverageLink.link_id,
    coverageLink.audience_id,
    COUNT(DISTINCT student.student_id) AS actual_member_count,
    CASE
        WHEN COUNT(DISTINCT student.student_id) > 0 THEN COUNT(DISTINCT student.student_id)
        WHEN ISNULL(audience.expected_count, 0) > 0 THEN audience.expected_count
        WHEN ISNULL(childExpected.expected_count, 0) > 0 THEN childExpected.expected_count
        ELSE 0
    END AS effective_member_count
INTO #CoverageAudienceCounts
FROM #CoverageLinks AS coverageLink
INNER JOIN dbo.Audience AS audience
    ON audience.id = coverageLink.audience_id
LEFT JOIN #CoverageStudents AS student
    ON student.link_id = coverageLink.link_id
   AND student.audience_id = coverageLink.audience_id
OUTER APPLY
(
    SELECT SUM(ISNULL(childAudience.expected_count, 0)) AS expected_count
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS childAudience
        ON childAudience.id = part.child_audience_id
       AND childAudience.AudienceType = N'group'
       AND ISNULL(childAudience.is_active, 1) = 1
    WHERE part.parent_audience_id = coverageLink.audience_id
) AS childExpected
GROUP BY
    coverageLink.link_id,
    coverageLink.audience_id,
    audience.expected_count,
    childExpected.expected_count;

CREATE UNIQUE CLUSTERED INDEX IX_CoverageAudienceCounts
    ON #CoverageAudienceCounts(link_id, audience_id);

SELECT
    coverageLink.link_id,
    coverageLink.audience_id,
    coverageLink.comp_term_id,
    coverageLink.class_type_id,
    coverageLink.series_id,
    ISNULL(seriesHours.actual_hours, 0) AS actual_hours,
    student.student_id,
    ISNULL(audienceCounts.actual_member_count, 0) AS actual_member_count,
    ISNULL(audienceCounts.effective_member_count, 0) AS effective_member_count
FROM #CoverageLinks AS coverageLink
LEFT JOIN #CoverageSeriesHours AS seriesHours
    ON seriesHours.series_id = coverageLink.series_id
LEFT JOIN #CoverageStudents AS student
    ON student.link_id = coverageLink.link_id
   AND student.audience_id = coverageLink.audience_id
LEFT JOIN #CoverageAudienceCounts AS audienceCounts
    ON audienceCounts.link_id = coverageLink.link_id
   AND audienceCounts.audience_id = coverageLink.audience_id
ORDER BY
    coverageLink.comp_term_id,
    coverageLink.class_type_id,
    coverageLink.series_id,
    student.student_id;

/* Нормативные составы возвращаются независимо от наличия x_Series_PlanLoad. */
SELECT DISTINCT
    audience.id AS audience_id,
    audience.AudienceType AS audience_type,
    audience.parent_audience_id,
    CAST(NULL AS int) AS part_parent_audience_id,
    subplanLink.subplan_id,
    audience.subject_id,
    COALESCE(NULLIF(LTRIM(RTRIM(audience.[Name])), N''), NULLIF(LTRIM(RTRIM(audience.[ShortName])), N''), N'') AS audience_name,
    groupSource.group_id
FROM dbo.Audience AS audience
INNER JOIN dbo.AudiencePlan AS planLink
    ON planLink.audience_id = audience.id
   AND planLink.nfirm = @nfirm
   AND planLink.plan_id = @educ_plan_id
INNER JOIN dbo.AudienceSubplan AS subplanLink
    ON subplanLink.audience_id = audience.id
   AND subplanLink.nfirm = @nfirm
OUTER APPLY
(
    SELECT child.id AS group_id
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS child
        ON child.id = part.child_audience_id
       AND child.AudienceType = N'group'
       AND ISNULL(child.is_active, 1) = 1
    WHERE part.parent_audience_id = audience.id
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.AudienceGroup AS childExternal
          WHERE childExternal.audience_id = child.id
      )

    UNION

    SELECT childExternal.group_id
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS child
        ON child.id = part.child_audience_id
       AND child.AudienceType = N'group'
       AND ISNULL(child.is_active, 1) = 1
    INNER JOIN dbo.AudienceGroup AS childExternal
        ON childExternal.audience_id = child.id
    WHERE part.parent_audience_id = audience.id

    UNION

    SELECT audience.id
    WHERE audience.AudienceType = N'group'
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.AudienceGroup AS ownExternal
          WHERE ownExternal.audience_id = audience.id
      )

    UNION

    SELECT ownExternal.group_id
    FROM dbo.AudienceGroup AS ownExternal
    WHERE ownExternal.audience_id = audience.id
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.AudiencePart AS part
          INNER JOIN dbo.Audience AS child
              ON child.id = part.child_audience_id
             AND child.AudienceType = N'group'
             AND ISNULL(child.is_active, 1) = 1
          WHERE part.parent_audience_id = audience.id
      )
) AS groupSource
WHERE audience.faculty_id = @nfirm
  AND audience.timetable_id = @timetable_id
  AND audience.year_enter = @year_enter
  AND audience.num_term = @num_term
  AND ISNULL(audience.is_active, 1) = 1;

/* Вкладом являются конкретные Schedule, включая их индивидуальные составы. */
SELECT
    scheduleRow.id AS schedule_id,
    scheduleRow.series_id,
    scheduleAudience.audience_id,
    CAST(COALESCE(seriesSlot.academic_hours, CASE
        WHEN ABS(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt)
            - ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0) * 45) <= 5
        THEN ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0)
        ELSE DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0
    END) AS decimal(10, 2)) AS academic_hours,
    ISNULL(scheduleRow.is_cancelled, 0) AS is_cancelled
FROM dbo.Schedule AS scheduleRow
INNER JOIN (SELECT DISTINCT series_id FROM #CoverageLinks) AS relevantSeries
    ON relevantSeries.series_id = scheduleRow.series_id
LEFT JOIN dbo.SeriesSlot AS seriesSlot
    ON seriesSlot.id = scheduleRow.series_slot_id
LEFT JOIN dbo.x_Schedule_Audience AS scheduleAudience
    ON scheduleAudience.schedule_id = scheduleRow.id
ORDER BY scheduleRow.series_id, scheduleRow.id, scheduleAudience.audience_id;

/* Все связи AudiencePart возвращаются отдельным набором, без схлопывания родителей. */
SELECT DISTINCT
    part.parent_audience_id,
    part.child_audience_id
FROM dbo.AudiencePart AS part
INNER JOIN dbo.Audience AS parentAudience
    ON parentAudience.id = part.parent_audience_id
   AND parentAudience.faculty_id = @nfirm
   AND parentAudience.timetable_id = @timetable_id
   AND parentAudience.year_enter = @year_enter
   AND parentAudience.num_term = @num_term
   AND ISNULL(parentAudience.is_active, 1) = 1
INNER JOIN dbo.Audience AS childAudience
    ON childAudience.id = part.child_audience_id
   AND childAudience.faculty_id = @nfirm
   AND childAudience.timetable_id = @timetable_id
   AND childAudience.year_enter = @year_enter
   AND childAudience.num_term = @num_term
   AND ISNULL(childAudience.is_active, 1) = 1
INNER JOIN dbo.AudiencePlan AS parentPlanLink
    ON parentPlanLink.audience_id = parentAudience.id
   AND parentPlanLink.nfirm = @nfirm
   AND parentPlanLink.plan_id = @educ_plan_id
INNER JOIN dbo.AudienceSubplan AS parentSubplanLink
    ON parentSubplanLink.audience_id = parentAudience.id
   AND parentSubplanLink.nfirm = @nfirm

DROP TABLE #CoverageStudents;
DROP TABLE #CoverageAudienceCounts;
DROP TABLE #CoverageSeriesHours;
DROP TABLE #CoverageLinks;
