SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF OBJECT_ID(N'msu_sched.dbo.AudienceGroup', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceGroup
    (
        id INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_AudienceGroup PRIMARY KEY,
        audience_id INT NOT NULL,
        nfirm INT NOT NULL,
        group_id INT NOT NULL,
        group_owner NVARCHAR(40) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudienceGroup_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AudienceGroup_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id) ON DELETE CASCADE,
        CONSTRAINT UQ_AudienceGroup UNIQUE (audience_id, nfirm, group_id)
    );

    CREATE INDEX IX_AudienceGroup_group
        ON msu_sched.dbo.AudienceGroup (nfirm, group_id, audience_id);
END;

IF OBJECT_ID(N'msu_sched.dbo.AudiencePlan', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudiencePlan
    (
        id INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_AudiencePlan PRIMARY KEY,
        audience_id INT NOT NULL,
        nfirm INT NOT NULL,
        plan_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudiencePlan_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AudiencePlan_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id) ON DELETE CASCADE,
        CONSTRAINT UQ_AudiencePlan UNIQUE (audience_id, nfirm, plan_id)
    );

    CREATE INDEX IX_AudiencePlan_plan
        ON msu_sched.dbo.AudiencePlan (nfirm, plan_id, audience_id);
END;

IF OBJECT_ID(N'msu_sched.dbo.AudienceSubplan', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceSubplan
    (
        id INT IDENTITY(1, 1) NOT NULL CONSTRAINT PK_AudienceSubplan PRIMARY KEY,
        audience_id INT NOT NULL,
        nfirm INT NOT NULL,
        subplan_id INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudienceSubplan_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AudienceSubplan_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id) ON DELETE CASCADE,
        CONSTRAINT UQ_AudienceSubplan UNIQUE (audience_id, nfirm, subplan_id)
    );

    CREATE INDEX IX_AudienceSubplan_subplan
        ON msu_sched.dbo.AudienceSubplan (nfirm, subplan_id, audience_id);
END;

;WITH LegacyGroups AS
(
    SELECT audience.id AS audience_id, audience.faculty_id AS nfirm, audience.base_group_id AS group_id
    FROM msu_sched.dbo.Audience AS audience
    WHERE audience.faculty_id IS NOT NULL
      AND audience.base_group_id IS NOT NULL

    UNION

    SELECT
        sourceRow.audience_id,
        audience.faculty_id,
        CASE
            WHEN LEN(LTRIM(RTRIM(sourceRow.source_key))) BETWEEN 1 AND 9
             AND LTRIM(RTRIM(sourceRow.source_key)) NOT LIKE N'%[^0-9]%'
                THEN CONVERT(INT, LTRIM(RTRIM(sourceRow.source_key)))
            ELSE NULL
        END
    FROM msu_sched.dbo.AudienceSource AS sourceRow
    INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = sourceRow.audience_id
    WHERE sourceRow.source_entity = N'group'
      AND audience.faculty_id IS NOT NULL
      AND LEN(LTRIM(RTRIM(sourceRow.source_key))) BETWEEN 1 AND 9
      AND LTRIM(RTRIM(sourceRow.source_key)) NOT LIKE N'%[^0-9]%'

    UNION

    SELECT part.parent_audience_id, child.faculty_id, child.base_group_id
    FROM msu_sched.dbo.AudiencePart AS part
    INNER JOIN msu_sched.dbo.Audience AS child ON child.id = part.child_audience_id
    WHERE child.faculty_id IS NOT NULL
      AND child.base_group_id IS NOT NULL
)
INSERT INTO msu_sched.dbo.AudienceGroup (audience_id, nfirm, group_id)
SELECT legacy.audience_id, legacy.nfirm, legacy.group_id
FROM LegacyGroups AS legacy
WHERE NOT EXISTS
(
    SELECT 1
    FROM msu_sched.dbo.AudienceGroup AS existing
    WHERE existing.audience_id = legacy.audience_id
      AND existing.nfirm = legacy.nfirm
      AND existing.group_id = legacy.group_id
);

;WITH PlanLinks AS
(
    SELECT audience.id AS audience_id, audience.faculty_id AS nfirm, audience.educplan_id AS plan_id
    FROM msu_sched.dbo.Audience AS audience
    WHERE audience.faculty_id IS NOT NULL
      AND audience.educplan_id IS NOT NULL

    UNION

    SELECT link.audience_id, link.nfirm, planYear.FK_Plan
    FROM msu_sched.dbo.AudienceGroup AS link
    INNER JOIN dbo.Group_Stud AS studentGroup
      ON studentGroup.Nfirm = link.nfirm
     AND studentGroup.PrK_Group_Stud = link.group_id
    INNER JOIN dbo.Plan_Year_Enter AS planYear
      ON planYear.Nfirm = studentGroup.Nfirm
     AND planYear.PrK_Plan_Year = studentGroup.FK_Plan_Year
)
INSERT INTO msu_sched.dbo.AudiencePlan (audience_id, nfirm, plan_id)
SELECT link.audience_id, link.nfirm, link.plan_id
FROM PlanLinks AS link
WHERE NOT EXISTS
(
    SELECT 1
    FROM msu_sched.dbo.AudiencePlan AS existing
    WHERE existing.audience_id = link.audience_id
      AND existing.nfirm = link.nfirm
      AND existing.plan_id = link.plan_id
);

;WITH SubplanLinks AS
(
    SELECT audience.id AS audience_id, audience.faculty_id AS nfirm, audience.subplan_id
    FROM msu_sched.dbo.Audience AS audience
    WHERE audience.faculty_id IS NOT NULL
      AND audience.subplan_id IS NOT NULL

    UNION

    SELECT link.audience_id, link.nfirm, studentGroup.FK_Sub_Plan
    FROM msu_sched.dbo.AudienceGroup AS link
    INNER JOIN dbo.Group_Stud AS studentGroup
      ON studentGroup.Nfirm = link.nfirm
     AND studentGroup.PrK_Group_Stud = link.group_id
    WHERE studentGroup.FK_Sub_Plan IS NOT NULL
)
INSERT INTO msu_sched.dbo.AudienceSubplan (audience_id, nfirm, subplan_id)
SELECT link.audience_id, link.nfirm, link.subplan_id
FROM SubplanLinks AS link
WHERE NOT EXISTS
(
    SELECT 1
    FROM msu_sched.dbo.AudienceSubplan AS existing
    WHERE existing.audience_id = link.audience_id
      AND existing.nfirm = link.nfirm
      AND existing.subplan_id = link.subplan_id
);

;WITH ProjectionCandidates AS
(
    SELECT
        projection.id AS projection_id,
        sourceAudience.id AS source_audience_id,
        COUNT(*) OVER (PARTITION BY projection.id) AS candidate_count
    FROM msu_sched.dbo.Audience AS projection
    INNER JOIN msu_sched.dbo.Audience AS sourceAudience
      ON sourceAudience.faculty_id = projection.faculty_id
     AND sourceAudience.timetable_id = projection.timetable_id
     AND ISNULL(sourceAudience.year_enter, -1) = ISNULL(projection.year_enter, -1)
     AND ISNULL(sourceAudience.num_term, -1) = ISNULL(projection.num_term, -1)
     AND sourceAudience.source_system <> N'plan_load_split'
     AND sourceAudience.[Name] = LEFT(projection.[Name], CHARINDEX(N' · пп ', projection.[Name]) - 1)
    WHERE projection.source_system = N'plan_load_split'
      AND projection.parent_audience_id IS NULL
      AND CHARINDEX(N' · пп ', projection.[Name]) > 1
      AND NOT EXISTS
      (
          SELECT 1
          FROM msu_sched.dbo.AudienceMember AS projectionMember
          WHERE projectionMember.audience_id = projection.id
            AND NOT EXISTS
            (
                SELECT 1
                FROM msu_sched.dbo.AudienceMember AS sourceMember
                WHERE sourceMember.audience_id = sourceAudience.id
                  AND sourceMember.student_id = projectionMember.student_id
            )
      )
)
UPDATE projection
SET parent_audience_id = candidate.source_audience_id,
    updated_at = SYSUTCDATETIME()
FROM msu_sched.dbo.Audience AS projection
INNER JOIN ProjectionCandidates AS candidate ON candidate.projection_id = projection.id
WHERE candidate.candidate_count = 1;

IF EXISTS
(
    SELECT 1
    FROM msu_sched.sys.indexes
    WHERE object_id = OBJECT_ID(N'msu_sched.dbo.Audience')
      AND [name] = N'IX_Audience_base_group'
)
    DROP INDEX IX_Audience_base_group ON msu_sched.dbo.Audience;

IF EXISTS
(
    SELECT 1
    FROM msu_sched.sys.indexes
    WHERE object_id = OBJECT_ID(N'msu_sched.dbo.Audience')
      AND [name] = N'IX_Audience_scope'
)
    DROP INDEX IX_Audience_scope ON msu_sched.dbo.Audience;

IF COL_LENGTH(N'msu_sched.dbo.Audience', N'base_group_id') IS NOT NULL
    ALTER TABLE msu_sched.dbo.Audience DROP COLUMN base_group_id;

IF COL_LENGTH(N'msu_sched.dbo.Audience', N'educplan_id') IS NOT NULL
    ALTER TABLE msu_sched.dbo.Audience DROP COLUMN educplan_id;

IF COL_LENGTH(N'msu_sched.dbo.Audience', N'subplan_id') IS NOT NULL
    ALTER TABLE msu_sched.dbo.Audience DROP COLUMN subplan_id;

CREATE INDEX IX_Audience_scope
    ON msu_sched.dbo.Audience (faculty_id, scope_type, timetable_id, subject_id, num_term, year_enter);

COMMIT TRANSACTION;
