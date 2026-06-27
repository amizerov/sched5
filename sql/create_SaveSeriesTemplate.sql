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
        - To support multiple teachers per series template, pass:
                @prepods_json as JSON array of objects: [{"id":123,"name":"Иванов"}, ...]
            (preferred; allows auto-creating missing rows in dbo.Prepod), or
                @prepod_ids_json as JSON array of ints: [123, 456, ...]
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
    @educplan_id  INT = NULL,
    @prepod_ids_json NVARCHAR(MAX) = NULL,
    @prepods_json NVARCHAR(MAX) = NULL,
    @facultet_id INT = NULL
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

    IF NOT EXISTS (SELECT 1 FROM dbo.Subject WITH (NOLOCK) WHERE id = @subject_id)
    BEGIN
        RAISERROR(N'Некорректный subject_id: предмет не найден в dbo.Subject', 16, 1);
        RETURN;
    END

    IF @facultet_id IS NOT NULL AND @facultet_id > 0
    BEGIN
        IF OBJECT_ID(N'dbo.Facultet', N'U') IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM dbo.Facultet WITH (NOLOCK) WHERE id = @facultet_id)
        BEGIN
            RAISERROR(N'Некорректный facultet_id: факультет не найден в dbo.Facultet', 16, 1);
            RETURN;
        END

        UPDATE dbo.Subject
        SET facultet_id = @facultet_id
        WHERE id = @subject_id
          AND (facultet_id IS NULL OR facultet_id <> @facultet_id);
    END

    DECLARE @Prepods TABLE (
        prepod_id INT NOT NULL PRIMARY KEY,
        prepod_name NVARCHAR(150) NULL,
        sort_key INT NOT NULL
    );

    IF @prepods_json IS NOT NULL AND ISJSON(@prepods_json) = 1
    BEGIN
        INSERT INTO @Prepods (prepod_id, prepod_name, sort_key)
        SELECT
            t.id,
            NULLIF(LTRIM(RTRIM(t.[name])), N''),
            CONVERT(INT, j.[key])
        FROM OPENJSON(@prepods_json) j
        CROSS APPLY OPENJSON(j.[value]) WITH (
            id INT '$.id',
            [name] NVARCHAR(150) '$.name'
        ) t
        WHERE t.id IS NOT NULL
          AND t.id > 0
          AND NOT EXISTS (SELECT 1 FROM @Prepods p WHERE p.prepod_id = t.id);
    END

    IF @prepod_ids_json IS NOT NULL AND ISJSON(@prepod_ids_json) = 1
    BEGIN
        INSERT INTO @Prepods (prepod_id, prepod_name, sort_key)
        SELECT
            id,
            NULL,
            sort_key
        FROM (
            SELECT
                CONVERT(INT, [value]) AS id,
                CONVERT(INT, [key]) AS sort_key
            FROM OPENJSON(@prepod_ids_json)
        ) t
        WHERE t.id IS NOT NULL
          AND t.id > 0
          AND NOT EXISTS (SELECT 1 FROM @Prepods p WHERE p.prepod_id = t.id);
    END

    IF NOT EXISTS (SELECT 1 FROM @Prepods) AND @prepod_id IS NOT NULL AND @prepod_id > 0
    BEGIN
        INSERT INTO @Prepods (prepod_id, prepod_name, sort_key) VALUES (@prepod_id, NULL, 0);
    END

    DECLARE @main_prepod_id INT = NULL;

    SELECT TOP (1)
        @main_prepod_id = prepod_id
    FROM @Prepods
    ORDER BY sort_key;

    -- Ensure teachers exist before inserting into dbo.Series (Series.prepod_id may have FK to dbo.Prepod.id)
    IF OBJECT_ID(N'dbo.Prepod', N'U') IS NOT NULL
       AND EXISTS (SELECT 1 FROM @Prepods)
    BEGIN
        UPDATE pr
        SET [Name] = p.prepod_name
        FROM dbo.Prepod pr WITH (UPDLOCK, HOLDLOCK)
        JOIN @Prepods p ON p.prepod_id = pr.id
        WHERE p.prepod_name IS NOT NULL
          AND p.prepod_name <> N''
          AND ISNULL(pr.[Name], N'') <> p.prepod_name;

        INSERT INTO dbo.Prepod (id, [Name])
        SELECT
            p.prepod_id,
            COALESCE(p.prepod_name, CONCAT(N'Преподаватель #', p.prepod_id))
        FROM @Prepods p
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.Prepod pr WITH (UPDLOCK, HOLDLOCK)
            WHERE pr.id = p.prepod_id
        );
    END

    DECLARE @Inserted TABLE (series_id INT NOT NULL);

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
    OUTPUT INSERTED.id INTO @Inserted(series_id)
    VALUES
    (
        @Name,
        @Description,
        @subject_id,
        @timetable_id,
        @educplan_id,
        @main_prepod_id,
        @classType_id,
        @hoursLoad
    );

    DECLARE @series_id INT;
    SELECT TOP (1) @series_id = series_id FROM @Inserted;

    IF @series_id IS NOT NULL AND OBJECT_ID(N'dbo.x_Prepod_Series', N'U') IS NOT NULL
    BEGIN
        INSERT INTO dbo.x_Prepod_Series (series_id, prepod_id)
        SELECT DISTINCT @series_id, p.prepod_id
        FROM @Prepods p
        WHERE NOT EXISTS (
            SELECT 1
            FROM dbo.x_Prepod_Series x
            WHERE x.series_id = @series_id
              AND x.prepod_id = p.prepod_id
        );
    END

    SELECT @series_id AS series_id;
END
GO

/*
-- Quick smoke test:
-- EXEC dbo.SaveSeriesTemplate
--     @Name = N'Test',
--     @TypeBusiness = 1,
--     @Kurs = 1,
--     @Educ_Year = 2025,
--     @subject_id = 1,
--     @prepod_id = NULL,
--     @classType_id = 1,
--     @hoursLoad = 0;
*/
