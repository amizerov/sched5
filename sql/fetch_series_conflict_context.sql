/*
  Полный read-only контекст конфликтующего регулярного занятия.
  Запускается только при открытии карточки конфликта в редакторе серии.
*/
DECLARE @timetable_id INT = 2204;
DECLARE @series_id INT = 1201;
DECLARE @source_slot_id INT = 2401;

-- APP_QUERY_BEGIN
SET NOCOUNT ON;

SELECT TOP (1)
    s.id AS series_id,
    s.[Name] AS series_name,
    ct.[Name] AS class_type_name,
    (plan_load.num_term + 1) / 2 AS kurs_number,
    NULLIF(LTRIM(RTRIM(educ_plan.Name_Plan)), N'') AS educ_plan_name,
    ss.id AS source_slot_id,
    ss.day_of_week,
    ss.para_num,
    CONVERT(CHAR(5), ss.start_time, 108) AS start_time,
    CONVERT(CHAR(5), ss.end_time, 108) AS end_time,
    ss.start_week,
    ss.end_week,
    ss.skip_weeks,
    COALESCE(NULLIF(LTRIM(RTRIM(ss.room_name)), N''), NULLIF(LTRIM(RTRIM(r.[Name])), N''), NULLIF(LTRIM(RTRIM(r.[Number])), N'')) AS room_name
FROM dbo.Series AS s
INNER JOIN dbo.SeriesSlot AS ss
    ON ss.series_id = s.id
LEFT JOIN dbo.ClassType AS ct
    ON ct.id = s.classType_id
INNER JOIN
(
    SELECT
        link.series_id,
        link.nfirm,
        link.educ_plan_id,
        MIN(link.num_term) AS num_term
    FROM dbo.x_Series_PlanLoad AS link
    GROUP BY
        link.series_id,
        link.nfirm,
        link.educ_plan_id
) AS plan_load
    ON plan_load.series_id = s.id
LEFT JOIN NewStud.dbo.Educ_Plan AS educ_plan
    ON educ_plan.PrK_Plan = plan_load.educ_plan_id
   AND educ_plan.NFirm = plan_load.nfirm
LEFT JOIN dbo.Room AS r
    ON r.id = ss.room_id
WHERE s.id = @series_id
  AND s.timetable_id = @timetable_id
  AND ss.id = @source_slot_id
  AND ISNULL(ss.is_active, 1) = 1;

SELECT DISTINCT
    p.id AS prepod_id,
    NULLIF(LTRIM(RTRIM(p.[Name])), N'') AS prepod_name
FROM dbo.Prepod AS p
WHERE EXISTS (
    SELECT 1
    FROM dbo.x_Prepod_Series AS xps
    WHERE xps.series_id = @series_id
      AND xps.prepod_id = p.id
)
OR EXISTS (
    SELECT 1
    FROM dbo.Series AS s
    WHERE s.id = @series_id
      AND s.prepod_id = p.id
)
ORDER BY prepod_name, prepod_id;

;WITH RootAudience AS
(
    SELECT xsa.audience_id
    FROM dbo.x_Series_Audience AS xsa
    WHERE xsa.series_id = @series_id

    UNION

    SELECT link.audience_id
    FROM dbo.x_Series_PlanLoad AS link
    WHERE link.series_id = @series_id
      AND link.audience_id IS NOT NULL
),
AudienceTree AS
(
    SELECT
        root.audience_id AS root_audience_id,
        root.audience_id,
        CAST(N',' + CONVERT(NVARCHAR(20), root.audience_id) + N',' AS NVARCHAR(MAX)) AS visited_path
    FROM RootAudience AS root

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CONVERT(NVARCHAR(20), part.child_audience_id) + N',' AS NVARCHAR(MAX))
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CONVERT(NVARCHAR(20), part.child_audience_id) + N',', tree.visited_path) = 0
)
SELECT DISTINCT
    a.id AS audience_id,
    a.[AudienceType] AS audience_type,
    COALESCE(NULLIF(LTRIM(RTRIM(a.[ShortName])), N''), NULLIF(LTRIM(RTRIM(a.[Name])), N''), N'Состав #' + CONVERT(NVARCHAR(20), a.id)) AS audience_name,
    ISNULL(a.expected_count, 0) AS expected_count,
    COUNT(DISTINCT member.student_id) AS actual_member_count
FROM RootAudience AS root
INNER JOIN dbo.Audience AS a
    ON a.id = root.audience_id
LEFT JOIN AudienceTree AS tree
    ON tree.root_audience_id = root.audience_id
LEFT JOIN dbo.AudienceMember AS member
    ON member.audience_id = tree.audience_id
GROUP BY
    a.id,
    a.[AudienceType],
    a.[ShortName],
    a.[Name],
    a.expected_count
ORDER BY audience_name, audience_id
OPTION (MAXRECURSION 50);

;WITH RootAudience AS
(
    SELECT xsa.audience_id
    FROM dbo.x_Series_Audience AS xsa
    WHERE xsa.series_id = @series_id

    UNION

    SELECT link.audience_id
    FROM dbo.x_Series_PlanLoad AS link
    WHERE link.series_id = @series_id
      AND link.audience_id IS NOT NULL
),
AudienceTree AS
(
    SELECT
        root.audience_id AS root_audience_id,
        root.audience_id,
        CAST(N',' + CONVERT(NVARCHAR(20), root.audience_id) + N',' AS NVARCHAR(MAX)) AS visited_path
    FROM RootAudience AS root

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CONVERT(NVARCHAR(20), part.child_audience_id) + N',' AS NVARCHAR(MAX))
    FROM AudienceTree AS tree
    INNER JOIN dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CONVERT(NVARCHAR(20), part.child_audience_id) + N',', tree.visited_path) = 0
),
AudienceMemberCounts AS
(
    SELECT
        tree.audience_id,
        COUNT(DISTINCT member.student_id) AS actual_member_count
    FROM AudienceTree AS tree
    LEFT JOIN dbo.AudienceMember AS member
        ON member.audience_id = tree.audience_id
    GROUP BY tree.audience_id
)
SELECT DISTINCT
    group_link.group_id,
    COALESCE(
        NULLIF(LTRIM(RTRIM(group_stud.Group_Name)), N''),
        NULLIF(LTRIM(RTRIM(a.[Name])), N''),
        N'Группа #' + CONVERT(NVARCHAR(20), group_link.group_id)
    ) AS group_name,
    CASE
        WHEN ISNULL(member_counts.actual_member_count, 0) > 0 THEN member_counts.actual_member_count
        WHEN ISNULL(a.expected_count, 0) > 0 THEN a.expected_count
        ELSE 0
    END AS student_count
FROM AudienceTree AS tree
INNER JOIN dbo.AudienceGroup AS group_link
    ON group_link.audience_id = tree.audience_id
LEFT JOIN dbo.Audience AS a
    ON a.id = tree.audience_id
LEFT JOIN AudienceMemberCounts AS member_counts
    ON member_counts.audience_id = tree.audience_id
LEFT JOIN NewStud.dbo.Group_Stud AS group_stud
    ON group_stud.NFirm = group_link.nfirm
   AND group_stud.PrK_Group_Stud = group_link.group_id
   AND (
        group_link.group_owner IS NULL
        OR LTRIM(RTRIM(group_link.group_owner)) = N''
        OR CONVERT(NVARCHAR(40), group_stud.Owner) = LTRIM(RTRIM(group_link.group_owner))
   )
ORDER BY group_name, group_link.group_id
OPTION (MAXRECURSION 50);
