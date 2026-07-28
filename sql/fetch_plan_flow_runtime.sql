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
        a.[Name] AS audience_name,
        a.updated_at
    FROM dbo.Audience AS a
    INNER JOIN dbo.AudiencePlan AS planLink
        ON planLink.audience_id = a.id
       AND planLink.nfirm = @nfirm
       AND planLink.plan_id = @educ_plan_id
    INNER JOIN dbo.AudienceSubplan AS subplanLink
        ON subplanLink.audience_id = a.id
       AND subplanLink.nfirm = @nfirm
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
    WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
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
    link.effective_audience_id AS audience_id,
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

;WITH RelevantSeriesLinks AS
(
    /*
      Источник принадлежности серии плановой нагрузке —
      только x_Series_PlanLoad.

      Дублирующие поля Series.educplan_id, Series.educ_year_start,
      Series.kurs, Series.subject_id, Series.classType_id,
      Series.hoursLoad и Series.weeks_count здесь не используются
      для определения нагрузки.
    */
    SELECT DISTINCT
        link.series_id,
        link.subject_id,
        link.class_type_id,
        link.hours_per_week,
        link.weeks_count,
        link.year_enter,
        link.num_term
    FROM dbo.x_Series_PlanLoad AS link
    INNER JOIN dbo.Series AS linkedSeries
        ON linkedSeries.id = link.series_id
    WHERE linkedSeries.timetable_id = @timetable_id
      AND link.nfirm = @nfirm
      AND link.educ_plan_id = @educ_plan_id
      AND link.year_enter = @year_enter
      AND link.num_term = @num_term
),
RelevantSeries AS
(
    /*
      Одна строка на серию и вариант нагрузки.

      Обычно все связи одной серии имеют одинаковые:
      subject_id, class_type_id, hours_per_week, weeks_count.
    */
    SELECT DISTINCT
        series_id,
        subject_id,
        class_type_id,
        hours_per_week,
        weeks_count,
        year_enter,
        num_term
    FROM RelevantSeriesLinks
),
SeriesPlanLoadAudiences AS
(
    SELECT DISTINCT
        relevant.series_id,
        audienceLink.audience_id
    FROM RelevantSeries AS relevant
    INNER JOIN dbo.x_Series_Audience AS audienceLink
        ON audienceLink.series_id = relevant.series_id
),
SeriesAudienceStudents AS
(
    SELECT
        xsa.series_id,
        member.student_id
    FROM SeriesPlanLoadAudiences AS xsa
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = xsa.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT
        xsa.series_id,
        childMember.student_id
    FROM SeriesPlanLoadAudiences AS xsa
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
                SELECT N', ' + audience.[Name]
                FROM SeriesPlanLoadAudiences AS nestedLink
                INNER JOIN dbo.Audience AS audience
                    ON audience.id = nestedLink.audience_id
                WHERE nestedLink.series_id = xsa.series_id
                ORDER BY audience.[Name]
                FOR XML PATH(''), TYPE
            ).value('.', 'nvarchar(max)'),
            1,
            2,
            N''
        ) AS audience_names
    FROM SeriesPlanLoadAudiences AS xsa
    GROUP BY xsa.series_id
),
SeriesScheduleStats AS
(
    SELECT
        scheduleRow.series_id,
        COUNT(*) AS lessons_count,
        CAST
        (
            SUM
            (
                DATEDIFF
                (
                    MINUTE,
                    scheduleRow.startDt,
                    scheduleRow.endDt
                ) / 45.0
            )
            AS DECIMAL(10, 2)
        ) AS planned_hours
    FROM dbo.Schedule AS scheduleRow
    INNER JOIN
    (
        SELECT DISTINCT series_id
        FROM RelevantSeries
    ) AS relevant
        ON relevant.series_id = scheduleRow.series_id
    WHERE ISNULL(scheduleRow.is_cancelled, 0) = 0
    GROUP BY scheduleRow.series_id
)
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
    COUNT(DISTINCT student.student_id) AS student_count,
    audiences.audience_names,
    ISNULL(scheduleStats.planned_hours, 0) AS planned_hours,
    ISNULL(scheduleStats.lessons_count, 0) AS lessons_count
FROM RelevantSeries AS relevant
INNER JOIN dbo.Series AS seriesRow
    ON seriesRow.id = relevant.series_id
LEFT JOIN dbo.Prepod AS prepod
    ON prepod.id = seriesRow.prepod_id
LEFT JOIN SeriesAudienceStudents AS student
    ON student.series_id = seriesRow.id
LEFT JOIN SeriesAudiences AS audiences
    ON audiences.series_id = seriesRow.id
LEFT JOIN SeriesScheduleStats AS scheduleStats
    ON scheduleStats.series_id = seriesRow.id
GROUP BY
    seriesRow.id,
    seriesRow.[Name],
    relevant.subject_id,
    relevant.class_type_id,
    relevant.hours_per_week,
    relevant.weeks_count,
    relevant.year_enter,
    relevant.num_term,
    seriesRow.prepod_id,
    prepod.[Name],
    audiences.audience_names,
    scheduleStats.planned_hours,
    scheduleStats.lessons_count
ORDER BY
    relevant.subject_id,
    relevant.class_type_id,
    relevant.hours_per_week,
    relevant.weeks_count,
    seriesRow.id;

;WITH RelevantSeries AS
(
    SELECT DISTINCT
        planLoadLink.series_id
    FROM dbo.x_Series_PlanLoad AS planLoadLink
    INNER JOIN dbo.Series AS seriesRow
        ON seriesRow.id = planLoadLink.series_id
    WHERE seriesRow.timetable_id = @timetable_id
      AND planLoadLink.nfirm = @nfirm
      AND planLoadLink.educ_plan_id = @educ_plan_id
      AND planLoadLink.year_enter = @year_enter
      AND planLoadLink.num_term = @num_term
),
RelevantAudiences AS
(
    SELECT DISTINCT
        audienceLink.series_id,
        audienceLink.audience_id
    FROM dbo.x_Series_Audience AS audienceLink
    INNER JOIN RelevantSeries AS relevantSeries
        ON relevantSeries.series_id = audienceLink.series_id
),
RelevantAudienceStudents AS
(
    SELECT
        relevant.series_id,
        relevant.audience_id,
        member.student_id
    FROM RelevantAudiences AS relevant
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = relevant.audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())

    UNION

    SELECT
        relevant.series_id,
        relevant.audience_id,
        member.student_id
    FROM RelevantAudiences AS relevant
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = relevant.audience_id
    INNER JOIN dbo.AudienceMember AS member
        ON member.audience_id = part.child_audience_id
       AND (member.valid_from IS NULL OR member.valid_from <= SYSUTCDATETIME())
       AND (member.valid_to IS NULL OR member.valid_to >= SYSUTCDATETIME())
)
SELECT
    relevant.series_id,
    relevant.audience_id,
    audience.[Name] AS audience_name,
    COUNT(DISTINCT member.student_id) AS member_count,
    COUNT(DISTINCT groupLink.group_id) AS group_count,
    STUFF
    (
        (
            SELECT N',' + CONVERT(nvarchar(20), exactGroup.group_id)
            FROM dbo.AudienceGroup AS exactGroup
            WHERE exactGroup.audience_id = relevant.audience_id
            ORDER BY exactGroup.group_id
            FOR XML PATH(''), TYPE
        ).value('.', 'nvarchar(max)'),
        1,
        1,
        N''
    ) AS group_ids
FROM RelevantAudiences AS relevant
INNER JOIN dbo.Audience AS audience
    ON audience.id = relevant.audience_id
LEFT JOIN RelevantAudienceStudents AS member
    ON member.series_id = relevant.series_id
   AND member.audience_id = relevant.audience_id
LEFT JOIN dbo.AudienceGroup AS groupLink
    ON groupLink.audience_id = relevant.audience_id
GROUP BY
    relevant.series_id,
    relevant.audience_id,
    audience.[Name]
ORDER BY
    relevant.series_id,
    audience.[Name],
    relevant.audience_id;

;WITH RelevantSeries AS
(
    SELECT DISTINCT
        planLoadLink.series_id
    FROM dbo.x_Series_PlanLoad AS planLoadLink
    INNER JOIN dbo.Series AS seriesRow
        ON seriesRow.id = planLoadLink.series_id
    WHERE seriesRow.timetable_id = @timetable_id
      AND planLoadLink.nfirm = @nfirm
      AND planLoadLink.educ_plan_id = @educ_plan_id
      AND planLoadLink.year_enter = @year_enter
      AND planLoadLink.num_term = @num_term
)
SELECT
    seriesSlot.series_id,
    seriesSlot.day_of_week,
    COALESCE(paraNum.[Number], seriesSlot.slot_index + 1) AS pair_number,
    NULLIF(LTRIM(RTRIM(seriesSlot.room_name)), N'') AS room_name
FROM dbo.SeriesSlot AS seriesSlot
INNER JOIN RelevantSeries AS relevantSeries
    ON relevantSeries.series_id = seriesSlot.series_id
LEFT JOIN dbo.ParaNum AS paraNum
    ON paraNum.id = seriesSlot.paraNum_id
WHERE seriesSlot.is_active = 1
ORDER BY
    seriesSlot.series_id,
    seriesSlot.day_of_week,
    seriesSlot.slot_index;