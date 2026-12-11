/*
  Параметры для ручного запуска файла в SSMS.
  Приложение выполняет только часть после маркера -- APP_QUERY_BEGIN.
*/
DECLARE @timetable_id int = 2204;
DECLARE @nfirm int = 5;
DECLARE @educ_plan_id int = 866;
DECLARE @year_enter int = 2025;
DECLARE @num_term int = 1;

-- APP_QUERY_BEGIN

SET NOCOUNT ON;

;WITH MatchingAudiences AS
(
    SELECT
        a.id AS audience_id,
        subplanLink.subplan_id,
        a.subject_id,
        a.AudienceType AS audience_type,
        a.parent_audience_id,
        a.course_no,
        a.year_enter,
        a.num_term,
        a.expected_count,
        CAST(NULL AS int) AS part_parent_audience_id,
        groupSource.group_ids,
        groupSource.group_names,
        COALESCE(NULLIF(LTRIM(RTRIM(a.[Name])), N''), NULLIF(LTRIM(RTRIM(a.[ShortName])), N''), N'') AS audience_name,
        a.updated_at
    FROM dbo.Audience AS a
    INNER JOIN dbo.AudiencePlan AS planLink
        ON planLink.audience_id = a.id
       AND planLink.nfirm = @nfirm
       AND planLink.plan_id = @educ_plan_id
    INNER JOIN dbo.AudienceSubplan AS subplanLink
        ON subplanLink.audience_id = a.id
       AND subplanLink.nfirm = @nfirm
    OUTER APPLY
    (
        SELECT STUFF
        (
            (
                SELECT N',' + CONVERT(nvarchar(20), sourceGroup.group_id)
                FROM
                (
                    SELECT child.id AS group_id
                    FROM dbo.AudiencePart AS part
                    INNER JOIN dbo.Audience AS child
                        ON child.id = part.child_audience_id
                       AND child.AudienceType = N'group'
                       AND ISNULL(child.is_active, 1) = 1
                    WHERE part.parent_audience_id = a.id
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
                    WHERE part.parent_audience_id = a.id

                    UNION

                    SELECT a.id
                    WHERE a.AudienceType = N'group'
                      AND NOT EXISTS
                      (
                          SELECT 1
                          FROM dbo.AudienceGroup AS ownExternal
                          WHERE ownExternal.audience_id = a.id
                      )

                    UNION

                    SELECT ownExternal.group_id
                    FROM dbo.AudienceGroup AS ownExternal
                    WHERE ownExternal.audience_id = a.id
                      AND NOT EXISTS
                      (
                          SELECT 1
                          FROM dbo.AudiencePart AS part
                          INNER JOIN dbo.Audience AS child
                              ON child.id = part.child_audience_id
                             AND child.AudienceType = N'group'
                             AND ISNULL(child.is_active, 1) = 1
                          WHERE part.parent_audience_id = a.id
                      )
                ) AS sourceGroup
                ORDER BY sourceGroup.group_id
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            1,
            N''
        ) AS group_ids
        , STUFF
        (
            (
                SELECT N',' + REPLACE(REPLACE(LTRIM(RTRIM(sourceGroup.group_name)), N',', N' '), N'|', N' ')
                FROM
                (
                    SELECT child.id AS group_id, child.[Name] AS group_name
                    FROM dbo.AudiencePart AS part
                    INNER JOIN dbo.Audience AS child
                        ON child.id = part.child_audience_id
                       AND child.AudienceType = N'group'
                       AND ISNULL(child.is_active, 1) = 1
                    WHERE part.parent_audience_id = a.id
                      AND NOT EXISTS
                      (
                          SELECT 1
                          FROM dbo.AudienceGroup AS childExternal
                          WHERE childExternal.audience_id = child.id
                      )

                    UNION

                    SELECT childExternal.group_id, child.[Name]
                    FROM dbo.AudiencePart AS part
                    INNER JOIN dbo.Audience AS child
                        ON child.id = part.child_audience_id
                       AND child.AudienceType = N'group'
                       AND ISNULL(child.is_active, 1) = 1
                    INNER JOIN dbo.AudienceGroup AS childExternal
                        ON childExternal.audience_id = child.id
                    WHERE part.parent_audience_id = a.id

                    UNION

                    SELECT a.id, a.[Name]
                    WHERE a.AudienceType = N'group'
                      AND NOT EXISTS
                      (
                          SELECT 1
                          FROM dbo.AudienceGroup AS ownExternal
                          WHERE ownExternal.audience_id = a.id
                      )

                    UNION

                    SELECT ownExternal.group_id, a.[Name]
                    FROM dbo.AudienceGroup AS ownExternal
                    WHERE ownExternal.audience_id = a.id
                      AND NOT EXISTS
                      (
                          SELECT 1
                          FROM dbo.AudiencePart AS part
                          INNER JOIN dbo.Audience AS child
                              ON child.id = part.child_audience_id
                             AND child.AudienceType = N'group'
                             AND ISNULL(child.is_active, 1) = 1
                          WHERE part.parent_audience_id = a.id
                      )
                ) AS sourceGroup
                ORDER BY sourceGroup.group_id
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            1,
            N''
        ) AS group_names
    ) AS groupSource
    WHERE a.faculty_id = @nfirm
      AND a.timetable_id = @timetable_id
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
    ma.audience_type,
    ma.group_ids,
    ma.group_names,
    ma.parent_audience_id,
    ma.part_parent_audience_id,
    ma.audience_name,
    ast.student_id
FROM MatchingAudiences AS ma
LEFT JOIN AudienceStudents AS ast
    ON ast.audience_id = ma.audience_id
ORDER BY ma.subplan_id, ma.subject_id, ma.updated_at DESC, ma.audience_id, ast.student_id;

;WITH RelevantPlanLoadLinks AS
(
    SELECT
        link.*,
        COALESCE(seriesAudience.audience_id, link.audience_id) AS effective_audience_id
    FROM dbo.x_Series_PlanLoad AS link
    INNER JOIN dbo.Series AS linkedSeries
        ON linkedSeries.id = link.series_id
    LEFT JOIN dbo.x_Series_Audience AS seriesAudience
        ON seriesAudience.series_id = link.series_id
    WHERE linkedSeries.timetable_id = @timetable_id
      AND link.nfirm = @nfirm
      AND link.educ_plan_id = @educ_plan_id
      AND link.year_enter = @year_enter
      AND link.num_term = @num_term
),
LinkedAudienceStudents AS
(
    SELECT
        relevantLink.id AS link_id,
        relevantLink.effective_audience_id,
        member.student_id
    FROM RelevantPlanLoadLinks AS relevantLink
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = relevantLink.effective_audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT
        relevantLink.id AS link_id,
        relevantLink.effective_audience_id,
        childMember.student_id
    FROM RelevantPlanLoadLinks AS relevantLink
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = relevantLink.effective_audience_id
    INNER JOIN dbo.AudienceMember AS childMember
        ON childMember.audience_id = part.child_audience_id
       AND (childMember.valid_from IS NULL OR childMember.valid_from <= SYSUTCDATETIME())
       AND (childMember.valid_to IS NULL OR childMember.valid_to >= SYSUTCDATETIME())
),
LinkedAudienceCounts AS
(
    SELECT
        relevantLink.id AS link_id,
        relevantLink.effective_audience_id,
        COUNT(DISTINCT linkedStudent.student_id) AS actual_member_count
    FROM RelevantPlanLoadLinks AS relevantLink
    LEFT JOIN LinkedAudienceStudents AS linkedStudent
        ON linkedStudent.link_id = relevantLink.id
       AND linkedStudent.effective_audience_id = relevantLink.effective_audience_id
    GROUP BY relevantLink.id, relevantLink.effective_audience_id
),
ScheduleHours AS
(
    SELECT
        scheduleRow.series_id,
        CAST(SUM(COALESCE(seriesSlot.academic_hours, CASE
            WHEN ABS(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt)
                - ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0) * 45) <= 5
            THEN ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0)
            ELSE DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0
        END)) AS DECIMAL(10, 2)) AS actual_hours
    FROM dbo.Schedule AS scheduleRow
    INNER JOIN
    (
        SELECT DISTINCT series_id
        FROM RelevantPlanLoadLinks
    ) AS relevantSeries
        ON relevantSeries.series_id = scheduleRow.series_id
    LEFT JOIN dbo.SeriesSlot AS seriesSlot
        ON seriesSlot.id = scheduleRow.series_slot_id
    WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
    GROUP BY scheduleRow.series_id
)
SELECT
    link.id AS link_id,
    link.series_id,
    link.sub_plan_id,
    link.comp_term_id,
    link.subject_id,
    link.class_type_id,
    link.hours_per_week,
    link.weeks_count,
    link.effective_audience_id AS audience_id,
    s.[Name] AS series_name,
    s.prepod_id,
    p.[Name] AS prepod_name,
    s.hoursLoad,
    ISNULL(scheduleHours.actual_hours, 0) AS actual_hours,
    ISNULL(audienceCounts.actual_member_count, 0) AS actual_member_count,
    CASE
        WHEN ISNULL(audienceCounts.actual_member_count, 0) > 0 THEN audienceCounts.actual_member_count
        WHEN ISNULL(audience.expected_count, 0) > 0 THEN audience.expected_count
        WHEN ISNULL(childExpected.expected_count, 0) > 0 THEN childExpected.expected_count
        ELSE 0
    END AS effective_member_count,
    s.subplan_id AS series_subplan_id,
    linkedStudent.student_id
FROM RelevantPlanLoadLinks AS link
INNER JOIN dbo.Series AS s
    ON s.id = link.series_id
LEFT JOIN dbo.Prepod AS p
    ON p.id = s.prepod_id
LEFT JOIN ScheduleHours AS scheduleHours
    ON scheduleHours.series_id = link.series_id
LEFT JOIN dbo.Audience AS audience
    ON audience.id = link.effective_audience_id
OUTER APPLY
(
    SELECT SUM(ISNULL(childAudience.expected_count, 0)) AS expected_count
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS childAudience
        ON childAudience.id = part.child_audience_id
       AND childAudience.AudienceType = N'group'
       AND ISNULL(childAudience.is_active, 1) = 1
    WHERE part.parent_audience_id = link.effective_audience_id
) AS childExpected
LEFT JOIN LinkedAudienceCounts AS audienceCounts
    ON audienceCounts.link_id = link.id
   AND audienceCounts.effective_audience_id = link.effective_audience_id
LEFT JOIN LinkedAudienceStudents AS linkedStudent
    ON linkedStudent.link_id = link.id
   AND linkedStudent.effective_audience_id = link.effective_audience_id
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

/*
  Материализуем рабочий набор серий один раз. Раньше одинаковые CTE с
  x_Series_PlanLoad, составами и участниками заново разворачивались для
  нескольких result set и особенно дорого выполнялись внутри FOR XML.
*/
SELECT DISTINCT
    link.series_id,
    link.subject_id,
    link.class_type_id,
    link.hours_per_week,
    link.weeks_count,
    link.year_enter,
    link.num_term
INTO #RelevantSeries
FROM dbo.x_Series_PlanLoad AS link
INNER JOIN dbo.Series AS linkedSeries
    ON linkedSeries.id = link.series_id
WHERE linkedSeries.timetable_id = @timetable_id
  AND link.nfirm = @nfirm
  AND link.educ_plan_id = @educ_plan_id
  AND link.year_enter = @year_enter
  AND link.num_term = @num_term;

CREATE NONCLUSTERED INDEX IX_RelevantSeries_Series
    ON #RelevantSeries(series_id);

SELECT DISTINCT series_id
INTO #RelevantSeriesIds
FROM #RelevantSeries;

CREATE UNIQUE CLUSTERED INDEX IX_RelevantSeriesIds
    ON #RelevantSeriesIds(series_id);

SELECT DISTINCT
    relevant.series_id,
    audienceLink.audience_id
INTO #SeriesPlanLoadAudiences
FROM #RelevantSeriesIds AS relevant
INNER JOIN dbo.x_Series_Audience AS audienceLink
    ON audienceLink.series_id = relevant.series_id;

CREATE UNIQUE CLUSTERED INDEX IX_SeriesPlanLoadAudiences
    ON #SeriesPlanLoadAudiences(series_id, audience_id);

/*
  The local group identity is Audience.id when a group is maintained in
  msu_sched. AudienceGroup remains a fallback for imported groups. Streams are
  expanded through AudiencePart so their displayed group count and group ids
  do not depend on NewStud.
*/
SELECT DISTINCT
    relevant.series_id,
    relevant.audience_id,
    child.id AS group_id
INTO #AudienceGroupMembers
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.AudiencePart AS part
    ON part.parent_audience_id = relevant.audience_id
INNER JOIN dbo.Audience AS child
    ON child.id = part.child_audience_id
   AND child.AudienceType = N'group'
   AND ISNULL(child.is_active, 1) = 1
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.AudienceGroup AS childExternal
    WHERE childExternal.audience_id = child.id
)

UNION

SELECT DISTINCT
    relevant.series_id,
    relevant.audience_id,
    childExternal.group_id
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.AudiencePart AS part
    ON part.parent_audience_id = relevant.audience_id
INNER JOIN dbo.Audience AS child
    ON child.id = part.child_audience_id
   AND child.AudienceType = N'group'
   AND ISNULL(child.is_active, 1) = 1
INNER JOIN dbo.AudienceGroup AS childExternal
    ON childExternal.audience_id = child.id

UNION

SELECT DISTINCT
    relevant.series_id,
    relevant.audience_id,
    audience.id AS group_id
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.Audience AS audience
    ON audience.id = relevant.audience_id
   AND audience.AudienceType = N'group'
   AND ISNULL(audience.is_active, 1) = 1
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.AudienceGroup AS ownExternal
    WHERE ownExternal.audience_id = audience.id
)

UNION

SELECT DISTINCT
    relevant.series_id,
    relevant.audience_id,
    ownExternal.group_id
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.AudienceGroup AS ownExternal
    ON ownExternal.audience_id = relevant.audience_id
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS child
        ON child.id = part.child_audience_id
       AND child.AudienceType = N'group'
       AND ISNULL(child.is_active, 1) = 1
    WHERE part.parent_audience_id = relevant.audience_id
);

CREATE UNIQUE CLUSTERED INDEX IX_AudienceGroupMembers
    ON #AudienceGroupMembers(series_id, audience_id, group_id);

SELECT DISTINCT
    sourceRow.series_id,
    sourceRow.audience_id,
    sourceRow.student_id
INTO #RelevantAudienceStudents
FROM
(
    SELECT
        relevant.series_id,
        relevant.audience_id,
        member.student_id
    FROM #SeriesPlanLoadAudiences AS relevant
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = relevant.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION ALL

    SELECT
        relevant.series_id,
        relevant.audience_id,
        member.student_id
    FROM #SeriesPlanLoadAudiences AS relevant
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = relevant.audience_id
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = part.child_audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())
) AS sourceRow;

CREATE UNIQUE CLUSTERED INDEX IX_RelevantAudienceStudents
    ON #RelevantAudienceStudents(series_id, audience_id, student_id);

SELECT
    student.series_id,
    student.audience_id,
    COUNT(*) AS member_count
INTO #AudienceMemberCounts
FROM #RelevantAudienceStudents AS student
GROUP BY student.series_id, student.audience_id;

CREATE UNIQUE CLUSTERED INDEX IX_AudienceMemberCounts
    ON #AudienceMemberCounts(series_id, audience_id);

/*
  Для состава без персональных участников ручная численность хранится в
  Audience.expected_count. Для пустого потока без собственной численности
  используются ожидаемые численности его дочерних учебных групп. Ручная
  численность заменяет, а не дополняет фактический состав.
*/
SELECT
    relevant.series_id,
    relevant.audience_id,
    CASE
        WHEN ISNULL(memberCounts.member_count, 0) > 0 THEN memberCounts.member_count
        WHEN ISNULL(audience.expected_count, 0) > 0 THEN audience.expected_count
        WHEN ISNULL(childExpected.expected_count, 0) > 0 THEN childExpected.expected_count
        ELSE 0
    END AS effective_member_count
INTO #AudienceEffectiveCounts
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.Audience AS audience
    ON audience.id = relevant.audience_id
LEFT JOIN #AudienceMemberCounts AS memberCounts
    ON memberCounts.series_id = relevant.series_id
   AND memberCounts.audience_id = relevant.audience_id
OUTER APPLY
(
    SELECT SUM(ISNULL(childAudience.expected_count, 0)) AS expected_count
    FROM dbo.AudiencePart AS part
    INNER JOIN dbo.Audience AS childAudience
        ON childAudience.id = part.child_audience_id
       AND childAudience.AudienceType = N'group'
       AND ISNULL(childAudience.is_active, 1) = 1
    WHERE part.parent_audience_id = relevant.audience_id
) AS childExpected;

CREATE UNIQUE CLUSTERED INDEX IX_AudienceEffectiveCounts
    ON #AudienceEffectiveCounts(series_id, audience_id);

SELECT
    effectiveCounts.series_id,
    SUM(effectiveCounts.effective_member_count) AS student_count
INTO #SeriesStudentCounts
FROM #AudienceEffectiveCounts AS effectiveCounts
GROUP BY effectiveCounts.series_id;

CREATE UNIQUE CLUSTERED INDEX IX_SeriesStudentCounts
    ON #SeriesStudentCounts(series_id);

SELECT
    relevant.series_id,
    relevant.audience_id,
    COUNT(DISTINCT groupMember.group_id) AS group_count,
    STUFF
    (
        (
            SELECT N',' + CONVERT(nvarchar(20), groupMemberList.group_id)
            FROM #AudienceGroupMembers AS groupMemberList
            WHERE groupMemberList.series_id = relevant.series_id
              AND groupMemberList.audience_id = relevant.audience_id
            ORDER BY groupMemberList.group_id
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'),
        1,
        1,
        N''
    ) AS group_ids
INTO #AudienceGroupStats
FROM #SeriesPlanLoadAudiences AS relevant
LEFT JOIN #AudienceGroupMembers AS groupMember
    ON groupMember.series_id = relevant.series_id
   AND groupMember.audience_id = relevant.audience_id
GROUP BY relevant.series_id, relevant.audience_id;

CREATE UNIQUE CLUSTERED INDEX IX_AudienceGroupStats
    ON #AudienceGroupStats(series_id, audience_id);

SELECT
    relevant.series_id,
    STUFF
    (
        (
            SELECT N', ' + audience.[Name]
            FROM #SeriesPlanLoadAudiences AS nestedLink
            INNER JOIN dbo.Audience AS audience
                ON audience.id = nestedLink.audience_id
            WHERE nestedLink.series_id = relevant.series_id
            ORDER BY audience.[Name]
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'),
        1,
        2,
        N''
    ) AS audience_names
INTO #SeriesAudienceNames
FROM #RelevantSeriesIds AS relevant;

CREATE UNIQUE CLUSTERED INDEX IX_SeriesAudienceNames
    ON #SeriesAudienceNames(series_id);

SELECT
    scheduleRow.series_id,
    COUNT(*) AS lessons_count,
    CAST
    (
        SUM(COALESCE(seriesSlot.academic_hours, CASE
            WHEN ABS(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt)
                - ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0) * 45) <= 5
            THEN ROUND(DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0, 0)
            ELSE DATEDIFF(MINUTE, scheduleRow.startDt, scheduleRow.endDt) / 45.0
        END))
        AS DECIMAL(10, 2)
    ) AS planned_hours
INTO #SeriesScheduleStats
FROM dbo.Schedule AS scheduleRow
INNER JOIN #RelevantSeriesIds AS relevant
    ON relevant.series_id = scheduleRow.series_id
LEFT JOIN dbo.SeriesSlot AS seriesSlot
    ON seriesSlot.id = scheduleRow.series_slot_id
WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
GROUP BY scheduleRow.series_id;

CREATE UNIQUE CLUSTERED INDEX IX_SeriesScheduleStats
    ON #SeriesScheduleStats(series_id);

SELECT
    seriesRow.id AS series_id,
    seriesRow.[Name] AS series_name,

    /* Контекст нагрузки берётся из x_Series_PlanLoad. */
    relevant.subject_id,
    relevant.class_type_id,
    relevant.hours_per_week,
    relevant.weeks_count,
    relevant.year_enter,
    relevant.num_term,

    seriesRow.prepod_id,
    prepod.[Name] AS prepod_name,
    ISNULL(studentCounts.student_count, 0) AS student_count,
    audiences.audience_names,
    ISNULL(scheduleStats.planned_hours, 0) AS planned_hours,
    ISNULL(scheduleStats.lessons_count, 0) AS lessons_count
FROM #RelevantSeries AS relevant
INNER JOIN dbo.Series AS seriesRow
    ON seriesRow.id = relevant.series_id
LEFT JOIN dbo.Prepod AS prepod
    ON prepod.id = seriesRow.prepod_id
LEFT JOIN #SeriesStudentCounts AS studentCounts
    ON studentCounts.series_id = seriesRow.id
LEFT JOIN #SeriesAudienceNames AS audiences
    ON audiences.series_id = seriesRow.id
LEFT JOIN #SeriesScheduleStats AS scheduleStats
    ON scheduleStats.series_id = seriesRow.id
ORDER BY
    relevant.subject_id,
    relevant.class_type_id,
    relevant.hours_per_week,
    relevant.weeks_count,
    seriesRow.id;

SELECT
    relevant.series_id,
    relevant.audience_id,
    audience.[Name] AS audience_name,
    ISNULL(effectiveCounts.effective_member_count, 0) AS member_count,
    ISNULL(groupStats.group_count, 0) AS group_count,
    groupStats.group_ids
FROM #SeriesPlanLoadAudiences AS relevant
INNER JOIN dbo.Audience AS audience
    ON audience.id = relevant.audience_id
LEFT JOIN #AudienceEffectiveCounts AS effectiveCounts
    ON effectiveCounts.series_id = relevant.series_id
   AND effectiveCounts.audience_id = relevant.audience_id
LEFT JOIN #AudienceGroupStats AS groupStats
    ON groupStats.series_id = relevant.series_id
   AND groupStats.audience_id = relevant.audience_id
ORDER BY
    relevant.series_id,
    audience.[Name],
    relevant.audience_id;

SELECT
    seriesSlot.series_id,
    seriesSlot.day_of_week,
    CASE
        WHEN seriesSlot.placement_mode = 'free' THEN NULL
        WHEN seriesSlot.placement_mode = 'pair' THEN paraNum.[Number]
        ELSE COALESCE(paraNum.[Number], seriesSlot.slot_index + 1)
    END AS pair_number,
    CONVERT(CHAR(5), seriesSlot.start_time, 108) AS start_time,
    CONVERT(CHAR(5), seriesSlot.end_time, 108) AS end_time,
    NULLIF(LTRIM(RTRIM(seriesSlot.room_name)), N'') AS room_name
FROM dbo.SeriesSlot AS seriesSlot
INNER JOIN #RelevantSeriesIds AS relevantSeries
    ON relevantSeries.series_id = seriesSlot.series_id
LEFT JOIN dbo.ParaNum AS paraNum
    ON paraNum.id = seriesSlot.paraNum_id
WHERE seriesSlot.is_active = 1
ORDER BY
    seriesSlot.series_id,
    seriesSlot.day_of_week,
    seriesSlot.slot_index;

/* Конкретные занятия и их актуальные составы нужны для group-based coverage. */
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
INNER JOIN #RelevantSeriesIds AS relevantSeries
    ON relevantSeries.series_id = scheduleRow.series_id
LEFT JOIN dbo.SeriesSlot AS seriesSlot
    ON seriesSlot.id = scheduleRow.series_slot_id
LEFT JOIN dbo.x_Schedule_Audience AS scheduleAudience
    ON scheduleAudience.schedule_id = scheduleRow.id
ORDER BY scheduleRow.series_id, scheduleRow.id, scheduleAudience.audience_id;

/* Все связи AudiencePart нужны resolver-у: одна группа может входить в несколько потоков. */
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

DROP TABLE #SeriesScheduleStats;
DROP TABLE #SeriesAudienceNames;
DROP TABLE #AudienceGroupStats;
DROP TABLE #AudienceGroupMembers;
DROP TABLE #AudienceEffectiveCounts;
DROP TABLE #AudienceMemberCounts;
DROP TABLE #SeriesStudentCounts;
DROP TABLE #RelevantAudienceStudents;
DROP TABLE #SeriesPlanLoadAudiences;
DROP TABLE #RelevantSeriesIds;
DROP TABLE #RelevantSeries;
