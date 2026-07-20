IF OBJECT_ID(N'msu_sched.dbo.Audience', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.Audience (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        [Name] NVARCHAR(200) NOT NULL,
        [ShortName] NVARCHAR(120) NULL,
        [Code] NVARCHAR(80) NULL,
        [AudienceType] NVARCHAR(20) NOT NULL,
        faculty_id INT NULL,
        course_no INT NULL,
        education_form_id INT NULL,
        education_level_id INT NULL,
        expected_count INT NULL,
        scope_type NVARCHAR(30) NULL,
        timetable_id INT NULL,
        subject_id INT NULL,
        num_term INT NULL,
        year_enter INT NULL,
        parent_audience_id INT NULL,
        source_system NVARCHAR(40) NULL,
        external_id NVARCHAR(120) NULL,
        is_active BIT NOT NULL CONSTRAINT DF_Audience_is_active DEFAULT (1),
        valid_from DATETIME2(0) NULL,
        valid_to DATETIME2(0) NULL,
        [Comment] NVARCHAR(500) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_Audience_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_Audience_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Audience_AudienceType CHECK ([AudienceType] IN (N'group', N'subgroup', N'stream', N'virtual')),
        CONSTRAINT CK_Audience_expected_count CHECK (expected_count IS NULL OR expected_count >= 0),
        CONSTRAINT CK_Audience_scope_type CHECK (scope_type IS NULL OR scope_type IN (N'faculty', N'plan', N'subject', N'timetable', N'series')),
        CONSTRAINT FK_Audience_parent FOREIGN KEY (parent_audience_id)
            REFERENCES msu_sched.dbo.Audience(id),
        CONSTRAINT CK_Audience_valid_range CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
    );

    CREATE INDEX IX_Audience_faculty_type_name
        ON msu_sched.dbo.Audience (faculty_id, [AudienceType], [Name]);

    CREATE INDEX IX_Audience_scope
        ON msu_sched.dbo.Audience (faculty_id, scope_type, timetable_id, subject_id, num_term, year_enter);

    CREATE INDEX IX_Audience_parent
        ON msu_sched.dbo.Audience (parent_audience_id);

    CREATE UNIQUE INDEX UX_Audience_Code
        ON msu_sched.dbo.Audience ([Code])
        WHERE [Code] IS NOT NULL;
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.AudienceMember', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceMember (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        audience_id INT NOT NULL,
        student_id INT NOT NULL,
        membership_type NVARCHAR(30) NULL,
        valid_from DATETIME2(0) NULL,
        valid_to DATETIME2(0) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudienceMember_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudienceMember_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AudienceMember_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id)
            ON DELETE CASCADE,
        CONSTRAINT CK_AudienceMember_valid_range CHECK (valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
    );

    CREATE UNIQUE INDEX UX_AudienceMember_unique
        ON msu_sched.dbo.AudienceMember (audience_id, student_id);

    CREATE INDEX IX_AudienceMember_student
        ON msu_sched.dbo.AudienceMember (student_id);
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.AudiencePart', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudiencePart (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        parent_audience_id INT NOT NULL,
        child_audience_id INT NOT NULL,
        part_role NVARCHAR(30) NULL,
        sort_order INT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AudiencePart_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_AudiencePart_parent FOREIGN KEY (parent_audience_id)
            REFERENCES msu_sched.dbo.Audience(id)
            ON DELETE CASCADE,
        CONSTRAINT FK_AudiencePart_child FOREIGN KEY (child_audience_id)
            REFERENCES msu_sched.dbo.Audience(id),
        CONSTRAINT UQ_AudiencePart_unique UNIQUE (parent_audience_id, child_audience_id),
        CONSTRAINT CK_AudiencePart_not_self CHECK (parent_audience_id <> child_audience_id)
    );

    CREATE INDEX IX_AudiencePart_child
        ON msu_sched.dbo.AudiencePart (child_audience_id);
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.AudienceSource', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceSource (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        audience_id INT NOT NULL,
        source_system NVARCHAR(40) NOT NULL,
        source_entity NVARCHAR(40) NOT NULL,
        source_key NVARCHAR(120) NOT NULL,
        last_sync_at DATETIME2(0) NULL,
        sync_hash NVARCHAR(128) NULL,
        CONSTRAINT FK_AudienceSource_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id)
            ON DELETE CASCADE,
        CONSTRAINT UQ_AudienceSource UNIQUE (audience_id, source_system, source_entity, source_key)
    );

    CREATE INDEX IX_AudienceSource_lookup
        ON msu_sched.dbo.AudienceSource (source_system, source_entity, source_key);
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.AudienceGroup', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceGroup (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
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
GO

IF OBJECT_ID(N'msu_sched.dbo.AudiencePlan', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudiencePlan (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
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
GO

IF OBJECT_ID(N'msu_sched.dbo.AudienceSubplan', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.AudienceSubplan (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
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
GO

IF OBJECT_ID(N'msu_sched.dbo.x_Series_Audience', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.x_Series_Audience (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        series_id INT NOT NULL,
        audience_id INT NOT NULL,
        role_type NVARCHAR(30) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_x_Series_Audience_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_x_Series_Audience_Series FOREIGN KEY (series_id)
            REFERENCES msu_sched.dbo.Series(id)
            ON DELETE CASCADE,
        CONSTRAINT FK_x_Series_Audience_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id)
            ON DELETE CASCADE,
        CONSTRAINT UQ_x_Series_Audience UNIQUE (series_id, audience_id)
    );

    CREATE INDEX IX_x_Series_Audience_series
        ON msu_sched.dbo.x_Series_Audience (series_id, role_type);
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.SeriesAudienceCheck', N'U') IS NULL
BEGIN
    CREATE TABLE msu_sched.dbo.SeriesAudienceCheck (
        id INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
        series_id INT NOT NULL,
        audience_id INT NOT NULL,
        check_type NVARCHAR(80) NOT NULL,
        severity NVARCHAR(20) NOT NULL,
        CheckMessage NVARCHAR(500) NOT NULL,
        details_json NVARCHAR(MAX) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_SeriesAudienceCheck_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT FK_SeriesAudienceCheck_Series FOREIGN KEY (series_id)
            REFERENCES msu_sched.dbo.Series(id)
            ON DELETE CASCADE,
        CONSTRAINT FK_SeriesAudienceCheck_Audience FOREIGN KEY (audience_id)
            REFERENCES msu_sched.dbo.Audience(id)
            ON DELETE CASCADE,
        CONSTRAINT CK_SeriesAudienceCheck_severity CHECK (severity IN (N'info', N'warning', N'error'))
    );

    CREATE INDEX IX_SeriesAudienceCheck_series
        ON msu_sched.dbo.SeriesAudienceCheck (series_id, audience_id, severity);
END;
GO
