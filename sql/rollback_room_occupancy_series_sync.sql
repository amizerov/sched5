SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Loads', N'source_series_id') IS NOT NULL
BEGIN
    DELETE group_item
    FROM dbo.LessonGroups AS group_item
    INNER JOIN dbo.Lessons AS lesson ON lesson.id = group_item.lesson_id
    INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
    WHERE load_item.source_series_id IS NOT NULL;

    DELETE lesson
    FROM dbo.Lessons AS lesson
    INNER JOIN dbo.Loads AS load_item ON load_item.id = lesson.load_id
    WHERE load_item.source_series_id IS NOT NULL;

    DELETE FROM dbo.Loads WHERE source_series_id IS NOT NULL;

    IF EXISTS (
        SELECT 1
        FROM sys.indexes
        WHERE object_id = OBJECT_ID(N'dbo.Loads')
          AND [name] = N'UX_Loads_SourceSeries_Pool'
    )
    BEGIN
        DROP INDEX UX_Loads_SourceSeries_Pool ON dbo.Loads;
    END;

    ALTER TABLE dbo.Loads DROP COLUMN source_series_id;
END;

COMMIT TRANSACTION;
