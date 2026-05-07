USE [msu_sched];
GO

/*
  Cleanup script for schedule data.

  Keeps:
    - dbo.Timetable.id = 1189
    - all dbo.Series rows linked to timetable 1189
    - all dbo.Schedule rows linked to those series
    - related rows in dbo.SeriesSlot, dbo.x_Prepod_Series, dbo.x_Schedule_Prepod

  Deletes:
    - all other timetables
    - all other series
    - all other schedule rows
    - auxiliary rows linked to deleted series/schedules

  Run on the target database only after verifying that timetable 1189 is the one to keep.
*/

SET NOCOUNT ON;
SET XACT_ABORT ON;
GO

DECLARE @KeepTimetableId INT = 1189;

IF NOT EXISTS (
    SELECT 1
    FROM dbo.Timetable
    WHERE id = @KeepTimetableId
)
BEGIN
    RAISERROR(N'Расписание с ID = 1189 не найдено. Очистка отменена.', 16, 1);
    RETURN;
END
GO

BEGIN TRANSACTION;
BEGIN TRY
    DECLARE @KeepTimetableId INT = 1189;

    DECLARE @KeepSeries TABLE (
        id INT NOT NULL PRIMARY KEY
    );

    DECLARE @KeepSchedules TABLE (
        id INT NOT NULL PRIMARY KEY
    );

    INSERT INTO @KeepSeries (id)
    SELECT s.id
    FROM dbo.Series s
    WHERE s.timetable_id = @KeepTimetableId;

    INSERT INTO @KeepSchedules (id)
    SELECT sc.id
    FROM dbo.Schedule sc
    INNER JOIN @KeepSeries ks ON ks.id = sc.series_id;

    PRINT N'Будет сохранено:';
    SELECT N'Timetable' AS entity, COUNT(*) AS cnt
    FROM dbo.Timetable
    WHERE id = @KeepTimetableId
    UNION ALL
    SELECT N'Series', COUNT(*) FROM @KeepSeries
    UNION ALL
    SELECT N'Schedule', COUNT(*) FROM @KeepSchedules;

    IF OBJECT_ID(N'dbo.x_Schedule_Prepod', N'U') IS NOT NULL
    BEGIN
        DELETE sp
        FROM dbo.x_Schedule_Prepod sp
        WHERE NOT EXISTS (
            SELECT 1
            FROM @KeepSchedules ks
            WHERE ks.id = sp.schedule_id
        );
    END

    DELETE sc
    FROM dbo.Schedule sc
    WHERE NOT EXISTS (
        SELECT 1
        FROM @KeepSchedules ks
        WHERE ks.id = sc.id
    );

    IF OBJECT_ID(N'dbo.x_Prepod_Series', N'U') IS NOT NULL
    BEGIN
        DELETE ps
        FROM dbo.x_Prepod_Series ps
        WHERE NOT EXISTS (
            SELECT 1
            FROM @KeepSeries ks
            WHERE ks.id = ps.series_id
        );
    END

    IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
    BEGIN
        DELETE ss
        FROM dbo.SeriesSlot ss
        WHERE NOT EXISTS (
            SELECT 1
            FROM @KeepSeries ks
            WHERE ks.id = ss.series_id
        );
    END

    DELETE s
    FROM dbo.Series s
    WHERE NOT EXISTS (
        SELECT 1
        FROM @KeepSeries ks
        WHERE ks.id = s.id
    );

    DELETE t
    FROM dbo.Timetable t
    WHERE t.id <> @KeepTimetableId;

    CREATE TABLE #Summary (
        entity NVARCHAR(100) NOT NULL,
        cnt INT NOT NULL
    );

    INSERT INTO #Summary (entity, cnt)
    SELECT N'Timetable', COUNT(*) FROM dbo.Timetable;

    INSERT INTO #Summary (entity, cnt)
    SELECT N'Series', COUNT(*) FROM dbo.Series;

    INSERT INTO #Summary (entity, cnt)
    SELECT N'Schedule', COUNT(*) FROM dbo.Schedule;

    IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
    BEGIN
        INSERT INTO #Summary (entity, cnt)
        SELECT N'SeriesSlot', COUNT(*) FROM dbo.SeriesSlot;
    END

    IF OBJECT_ID(N'dbo.x_Prepod_Series', N'U') IS NOT NULL
    BEGIN
        INSERT INTO #Summary (entity, cnt)
        SELECT N'x_Prepod_Series', COUNT(*) FROM dbo.x_Prepod_Series;
    END

    IF OBJECT_ID(N'dbo.x_Schedule_Prepod', N'U') IS NOT NULL
    BEGIN
        INSERT INTO #Summary (entity, cnt)
        SELECT N'x_Schedule_Prepod', COUNT(*) FROM dbo.x_Schedule_Prepod;
    END

    PRINT N'Остаток после очистки:';
    SELECT entity, cnt
    FROM #Summary
    ORDER BY entity;

    DROP TABLE #Summary;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT > 0
        ROLLBACK TRANSACTION;

    DECLARE @ErrorMessage NVARCHAR(4000) = ERROR_MESSAGE();
    DECLARE @ErrorSeverity INT = ERROR_SEVERITY();
    DECLARE @ErrorState INT = ERROR_STATE();

    RAISERROR(@ErrorMessage, @ErrorSeverity, @ErrorState);
END CATCH;
GO