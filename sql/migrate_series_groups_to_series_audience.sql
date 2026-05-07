SET NOCOUNT ON;

IF OBJECT_ID(N'msu_sched.dbo.Audience', N'U') IS NULL
   OR OBJECT_ID(N'msu_sched.dbo.AudienceSource', N'U') IS NULL
    OR OBJECT_ID(N'msu_sched.dbo.x_Series_Audience', N'U') IS NULL
    OR OBJECT_ID(N'msu_sched.dbo.x_Series_Group', N'U') IS NULL
   OR OBJECT_ID(N'msu_sched.dbo.[Group]', N'U') IS NULL
BEGIN
    RAISERROR(N'Audience schema or legacy series-group tables are missing.', 16, 1);
    RETURN;
END;

INSERT INTO msu_sched.dbo.Audience (
    [Name],
    [ShortName],
    [Code],
    [AudienceType],
    faculty_id,
    course_no,
    base_group_id,
    source_system,
    external_id,
    is_active,
    [Comment]
)
SELECT
    g.[Name],
    g.[Name],
    CONCAT(N'group:', g.gid),
    N'group',
    f.NFirm,
    g.kurs,
    g.gid,
    N'newstud',
    CAST(g.gid AS NVARCHAR(120)),
    1,
    N'Auto-migrated from msu_sched.dbo.[Group]'
FROM msu_sched.dbo.[Group] g
LEFT JOIN msu_sched.dbo.Facultet f ON f.id = g.facultet_id
LEFT JOIN msu_sched.dbo.Audience a
    ON a.[AudienceType] = N'group'
   AND a.base_group_id = g.gid
WHERE g.gid IS NOT NULL
  AND a.id IS NULL;

INSERT INTO msu_sched.dbo.AudienceSource (
    audience_id,
    source_system,
    source_entity,
    source_key,
    last_sync_at
)
SELECT
    a.id,
    N'newstud',
    N'group',
    CAST(a.base_group_id AS NVARCHAR(120)),
    SYSUTCDATETIME()
FROM msu_sched.dbo.Audience a
LEFT JOIN msu_sched.dbo.AudienceSource src
    ON src.audience_id = a.id
   AND src.source_system = N'newstud'
   AND src.source_entity = N'group'
   AND src.source_key = CAST(a.base_group_id AS NVARCHAR(120))
WHERE a.[AudienceType] = N'group'
  AND a.base_group_id IS NOT NULL
  AND src.id IS NULL;

INSERT INTO msu_sched.dbo.x_Series_Audience (series_id, audience_id, role_type)
SELECT DISTINCT
    sg.series_id,
    a.id,
    CASE WHEN ROW_NUMBER() OVER (PARTITION BY sg.series_id ORDER BY a.id) = 1 THEN N'primary' ELSE N'secondary' END
FROM msu_sched.dbo.x_Series_Group sg
JOIN msu_sched.dbo.[Group] g
    ON g.id = sg.group_id
JOIN msu_sched.dbo.Audience a
    ON a.[AudienceType] = N'group'
   AND a.base_group_id = g.gid
LEFT JOIN msu_sched.dbo.x_Series_Audience sa
    ON sa.series_id = sg.series_id
   AND sa.audience_id = a.id
WHERE sa.id IS NULL;
