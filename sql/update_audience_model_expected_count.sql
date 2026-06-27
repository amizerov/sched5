IF OBJECT_ID(N'msu_sched.dbo.Audience', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'expected_count') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD expected_count INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'scope_type') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD scope_type NVARCHAR(30) NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'timetable_id') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD timetable_id INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'educplan_id') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD educplan_id INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'subplan_id') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD subplan_id INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'subject_id') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD subject_id INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'num_term') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD num_term INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'year_enter') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD year_enter INT NULL;
    IF COL_LENGTH(N'msu_sched.dbo.Audience', N'parent_audience_id') IS NULL
        ALTER TABLE msu_sched.dbo.Audience ADD parent_audience_id INT NULL;
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.Audience', N'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Audience_expected_count' AND parent_object_id = OBJECT_ID(N'msu_sched.dbo.Audience'))
        ALTER TABLE msu_sched.dbo.Audience ADD CONSTRAINT CK_Audience_expected_count CHECK (expected_count IS NULL OR expected_count >= 0);
    IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'CK_Audience_scope_type' AND parent_object_id = OBJECT_ID(N'msu_sched.dbo.Audience'))
        ALTER TABLE msu_sched.dbo.Audience ADD CONSTRAINT CK_Audience_scope_type CHECK (scope_type IS NULL OR scope_type IN (N'faculty', N'plan', N'subject', N'timetable', N'series'));
    IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Audience_parent' AND parent_object_id = OBJECT_ID(N'msu_sched.dbo.Audience'))
        ALTER TABLE msu_sched.dbo.Audience ADD CONSTRAINT FK_Audience_parent FOREIGN KEY (parent_audience_id) REFERENCES msu_sched.dbo.Audience(id);
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Audience_scope' AND object_id = OBJECT_ID(N'msu_sched.dbo.Audience'))
        CREATE INDEX IX_Audience_scope ON msu_sched.dbo.Audience (faculty_id, scope_type, timetable_id, educplan_id, subplan_id, subject_id, num_term, year_enter);
    IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Audience_parent' AND object_id = OBJECT_ID(N'msu_sched.dbo.Audience'))
        CREATE INDEX IX_Audience_parent ON msu_sched.dbo.Audience (parent_audience_id);
END;
GO
