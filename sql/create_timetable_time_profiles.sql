USE [msu_sched];
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TimetableTimeProfile
    (
        id INT IDENTITY(1,1) NOT NULL,
        timetable_id INT NOT NULL,
        [name] NVARCHAR(255) NOT NULL,
        education_level_id INT NULL,
        course_no INT NULL,
        education_form_id INT NULL,
        default_bell_schema_id INT NULL,
        row_version ROWVERSION NOT NULL,
        CONSTRAINT PK_TimetableTimeProfile PRIMARY KEY CLUSTERED (id),
        CONSTRAINT CK_TimetableTimeProfile_Scope CHECK
        (
            (education_level_id IS NULL AND course_no IS NULL AND education_form_id IS NULL)
            OR
            (education_level_id IS NOT NULL AND course_no IS NOT NULL AND education_form_id IS NOT NULL)
        ),
        CONSTRAINT FK_TimetableTimeProfile_Timetable FOREIGN KEY (timetable_id)
            REFERENCES dbo.Timetable(id),
        CONSTRAINT FK_TimetableTimeProfile_EducLevel FOREIGN KEY (education_level_id)
            REFERENCES dbo.Educ_Level(id),
        CONSTRAINT FK_TimetableTimeProfile_DefaultBellSchema FOREIGN KEY (default_bell_schema_id)
            REFERENCES dbo.BellSchema(id)
    );
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.key_constraints
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [type] = N'PK'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfile
        ADD CONSTRAINT PK_TimetableTimeProfile PRIMARY KEY CLUSTERED (id);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.check_constraints
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'CK_TimetableTimeProfile_Scope'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfile WITH CHECK
        ADD CONSTRAINT CK_TimetableTimeProfile_Scope CHECK
        (
            (education_level_id IS NULL AND course_no IS NULL AND education_form_id IS NULL)
            OR
            (education_level_id IS NOT NULL AND course_no IS NOT NULL AND education_form_id IS NOT NULL)
        );
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.foreign_keys
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'FK_TimetableTimeProfile_Timetable'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfile WITH CHECK
        ADD CONSTRAINT FK_TimetableTimeProfile_Timetable
        FOREIGN KEY (timetable_id) REFERENCES dbo.Timetable(id);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.foreign_keys
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'FK_TimetableTimeProfile_EducLevel'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfile WITH CHECK
        ADD CONSTRAINT FK_TimetableTimeProfile_EducLevel
        FOREIGN KEY (education_level_id) REFERENCES dbo.Educ_Level(id);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.foreign_keys
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'FK_TimetableTimeProfile_DefaultBellSchema'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfile WITH CHECK
        ADD CONSTRAINT FK_TimetableTimeProfile_DefaultBellSchema
        FOREIGN KEY (default_bell_schema_id) REFERENCES dbo.BellSchema(id);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.indexes
       WHERE object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'UX_TimetableTimeProfile_Default'
   )
BEGIN
    CREATE UNIQUE INDEX UX_TimetableTimeProfile_Default
        ON dbo.TimetableTimeProfile (timetable_id)
        WHERE education_level_id IS NULL
          AND course_no IS NULL
          AND education_form_id IS NULL;
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.indexes
       WHERE object_id = OBJECT_ID(N'dbo.TimetableTimeProfile')
         AND [name] = N'UX_TimetableTimeProfile_Exact'
   )
BEGIN
    CREATE UNIQUE INDEX UX_TimetableTimeProfile_Exact
        ON dbo.TimetableTimeProfile
        (
            timetable_id,
            education_level_id,
            course_no,
            education_form_id
        )
        WHERE education_level_id IS NOT NULL
          AND course_no IS NOT NULL
          AND education_form_id IS NOT NULL;
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TimetableTimeProfileDay
    (
        profile_id INT NOT NULL,
        day_of_week TINYINT NOT NULL,
        bell_schema_id INT NULL,
        CONSTRAINT PK_TimetableTimeProfileDay PRIMARY KEY CLUSTERED (profile_id, day_of_week),
        CONSTRAINT CK_TimetableTimeProfileDay_Day CHECK (day_of_week BETWEEN 0 AND 5),
        CONSTRAINT FK_TimetableTimeProfileDay_Profile FOREIGN KEY (profile_id)
            REFERENCES dbo.TimetableTimeProfile(id) ON DELETE CASCADE,
        CONSTRAINT FK_TimetableTimeProfileDay_BellSchema FOREIGN KEY (bell_schema_id)
            REFERENCES dbo.BellSchema(id)
    );
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.key_constraints
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfileDay')
         AND [type] = N'PK'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfileDay
        ADD CONSTRAINT PK_TimetableTimeProfileDay PRIMARY KEY CLUSTERED (profile_id, day_of_week);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.check_constraints
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfileDay')
         AND [name] = N'CK_TimetableTimeProfileDay_Day'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfileDay WITH CHECK
        ADD CONSTRAINT CK_TimetableTimeProfileDay_Day CHECK (day_of_week BETWEEN 0 AND 5);
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.foreign_keys
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfileDay')
         AND [name] = N'FK_TimetableTimeProfileDay_Profile'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfileDay WITH CHECK
        ADD CONSTRAINT FK_TimetableTimeProfileDay_Profile
        FOREIGN KEY (profile_id) REFERENCES dbo.TimetableTimeProfile(id) ON DELETE CASCADE;
END;

IF OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NOT NULL
   AND NOT EXISTS
   (
       SELECT 1 FROM sys.foreign_keys
       WHERE parent_object_id = OBJECT_ID(N'dbo.TimetableTimeProfileDay')
         AND [name] = N'FK_TimetableTimeProfileDay_BellSchema'
   )
BEGIN
    ALTER TABLE dbo.TimetableTimeProfileDay WITH CHECK
        ADD CONSTRAINT FK_TimetableTimeProfileDay_BellSchema
        FOREIGN KEY (bell_schema_id) REFERENCES dbo.BellSchema(id);
END;

-- education_form_id intentionally has no cross-database FK.
-- Future write APIs must validate it against NewStud.dbo.Form_Education.
-- This migration performs no INSERT, UPDATE, DELETE or backfill.
GO
