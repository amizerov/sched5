/*
  Creates stored procedure used by app/schedule/series/new/actions.ts

  Error seen:
    Could not find stored procedure 'msu_sched..SaveSeriesTemplate'

  This script creates: msu_sched.dbo.SaveSeriesTemplate
  (double-dot call msu_sched..SaveSeriesTemplate resolves to dbo schema).

  Notes:
    - Your current app calls the procedure positionally with 8 args:
            @Name, @TypeBusiness, @Kurs, @Educ_Year, @subject_id, @prepod_id, @classType_id, @hoursLoad
        Even though dbo.Series does NOT have TypeBusiness/Kurs/Educ_Year columns.
        We keep these parameters for compatibility, but ignore them in INSERT.
    - Extra optional parameters are appended so the positional call still works.
*/

USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.SaveSeriesTemplate', N'P') IS NULL
BEGIN
    EXEC(N'CREATE PROCEDURE dbo.SaveSeriesTemplate AS BEGIN SET NOCOUNT ON; END');
END
GO

ALTER PROCEDURE dbo.SaveSeriesTemplate
    @Name         NVARCHAR(200),
    @TypeBusiness INT,
    @Kurs         INT,
    @Educ_Year    INT,
    @subject_id   INT = NULL,
    @prepod_id    INT = NULL,
    @classType_id INT = NULL,
    @hoursLoad    INT = NULL,
    @Description  NVARCHAR(MAX) = NULL,
    @timetable_id INT = NULL,
    @educplan_id  INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    IF @Name IS NULL OR LTRIM(RTRIM(@Name)) = N''
    BEGIN
        RAISERROR(N'Name is required', 16, 1);
        RETURN;
    END

    -- dbo.Series.subject_id is NOT NULL
    IF @subject_id IS NULL OR @subject_id <= 0
    BEGIN
        RAISERROR(N'subject_id is required', 16, 1);
        RETURN;
    END

    INSERT INTO dbo.Series
    (
        [Name],
        [Description],
        subject_id,
        timetable_id,
        educplan_id,
        prepod_id,
        classType_id,
        hoursLoad
    )
    OUTPUT INSERTED.id AS series_id
    VALUES
    (
        @Name,
        @Description,
        @subject_id,
        @timetable_id,
        @educplan_id,
        @prepod_id,
        @classType_id,
        @hoursLoad
    );
END
GO

/*
-- Quick smoke test:
-- EXEC dbo.SaveSeriesTemplate
--     @Name = N'Test',
--     @TypeBusiness = 1,
--     @Kurs = 1,
--     @Educ_Year = 2025,
--     @subject_id = NULL,
--     @prepod_id = NULL,
--     @classType_id = 1,
--     @hoursLoad = 0;
*/
