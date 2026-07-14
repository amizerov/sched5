SET NOCOUNT ON;
SET XACT_ABORT ON;

IF OBJECT_ID(N'dbo.PlanLoadPrepod', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.PlanLoadPrepod (
        id INT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_PlanLoadPrepod PRIMARY KEY,
        faculty_id INT NOT NULL,
        timetable_id INT NOT NULL,
        educ_plan_id INT NOT NULL,
        sub_plan_id INT NOT NULL,
        comp_term_id INT NOT NULL,
        subject_id INT NOT NULL,
        class_type_id INT NOT NULL,
        prepod_id INT NULL,
        prepod_name NVARCHAR(255) NOT NULL,
        created_at DATETIME2 NOT NULL
            CONSTRAINT DF_PlanLoadPrepod_created_at DEFAULT SYSDATETIME(),
        updated_at DATETIME2 NOT NULL
            CONSTRAINT DF_PlanLoadPrepod_updated_at DEFAULT SYSDATETIME()
    );

    CREATE UNIQUE INDEX UX_PlanLoadPrepod_context
        ON dbo.PlanLoadPrepod (
            timetable_id,
            educ_plan_id,
            sub_plan_id,
            comp_term_id,
            class_type_id
        );
END;

IF EXISTS (
    SELECT 1
    FROM sys.columns
    WHERE object_id = OBJECT_ID(N'dbo.PlanLoadPrepod')
      AND [name] = N'prepod_id'
      AND is_nullable = 0
)
BEGIN
    ALTER TABLE dbo.PlanLoadPrepod ALTER COLUMN prepod_id INT NULL;
END;

BEGIN TRANSACTION;

UPDATE assignment WITH (UPDLOCK, SERIALIZABLE)
SET
    faculty_id = @faculty_id,
    subject_id = @subject_id,
    prepod_id = @prepod_id,
    prepod_name = @prepod_name,
    updated_at = SYSDATETIME()
FROM dbo.PlanLoadPrepod AS assignment
WHERE assignment.timetable_id = @timetable_id
  AND assignment.educ_plan_id = @educ_plan_id
  AND assignment.sub_plan_id = @sub_plan_id
  AND assignment.comp_term_id = @comp_term_id
  AND assignment.class_type_id = @class_type_id;

IF @@ROWCOUNT = 0
BEGIN
    INSERT INTO dbo.PlanLoadPrepod (
        faculty_id,
        timetable_id,
        educ_plan_id,
        sub_plan_id,
        comp_term_id,
        subject_id,
        class_type_id,
        prepod_id,
        prepod_name
    )
    VALUES (
        @faculty_id,
        @timetable_id,
        @educ_plan_id,
        @sub_plan_id,
        @comp_term_id,
        @subject_id,
        @class_type_id,
        @prepod_id,
        @prepod_name
    );
END;

COMMIT TRANSACTION;
