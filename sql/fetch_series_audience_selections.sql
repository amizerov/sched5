SET NOCOUNT ON;

;WITH LinkedAudience AS
(
    SELECT
        a.id,
        a.[Name] AS name,
        a.[ShortName] AS short_name,
        a.[Code] AS code,
        a.[AudienceType] AS audience_type,
        a.faculty_id,
        a.course_no,
        a.education_form_id,
        a.education_level_id,
        (
            SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.group_id) END
            FROM msu_sched.dbo.AudienceGroup AS link
            WHERE link.audience_id = a.id
        ) AS base_group_id,
        a.expected_count,
        a.scope_type,
        a.timetable_id,
        (
            SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.plan_id) END
            FROM msu_sched.dbo.AudiencePlan AS link
            WHERE link.audience_id = a.id
        ) AS educplan_id,
        (
            SELECT CASE WHEN COUNT(*) = 1 THEN MAX(link.subplan_id) END
            FROM msu_sched.dbo.AudienceSubplan AS link
            WHERE link.audience_id = a.id
        ) AS subplan_id,
        a.subject_id,
        a.num_term,
        a.year_enter,
        a.parent_audience_id,
        a.source_system,
        a.external_id,
        a.is_active,
        a.valid_from,
        a.valid_to,
        a.[Comment] AS comment,
        a.created_at,
        a.updated_at,
        xsa.role_type
    FROM msu_sched.dbo.x_Series_Audience AS xsa
    INNER JOIN msu_sched.dbo.Audience AS a
        ON a.id = xsa.audience_id
    WHERE xsa.series_id = @series_id
),
AudienceTree AS
(
    SELECT
        la.id AS root_audience_id,
        la.id AS audience_id,
        CAST(N',' + CAST(la.id AS nvarchar(20)) + N',' AS nvarchar(max)) AS visited_path
    FROM LinkedAudience AS la

    UNION ALL

    SELECT
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CAST(part.child_audience_id AS nvarchar(20)) + N',' AS nvarchar(max))
    FROM AudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS nvarchar(20)) + N',', tree.visited_path) = 0
),
AudienceStudents AS
(
    SELECT tree.root_audience_id AS audience_id, am.student_id
    FROM AudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudienceMember AS am
        ON am.audience_id = tree.audience_id
)
SELECT
    la.*,
    COUNT(DISTINCT ast.student_id) AS actual_member_count
FROM LinkedAudience AS la
LEFT JOIN AudienceStudents AS ast
    ON ast.audience_id = la.id
GROUP BY
    la.id, la.name, la.short_name, la.code, la.audience_type,
    la.faculty_id, la.course_no, la.education_form_id, la.education_level_id,
    la.base_group_id, la.expected_count, la.scope_type, la.timetable_id,
    la.educplan_id, la.subplan_id, la.subject_id, la.num_term, la.year_enter,
    la.parent_audience_id, la.source_system, la.external_id, la.is_active,
    la.valid_from, la.valid_to, la.comment, la.created_at, la.updated_at,
    la.role_type
ORDER BY
    CASE WHEN la.role_type = N'primary' THEN 0 ELSE 1 END,
    la.name
OPTION (MAXRECURSION 50);
