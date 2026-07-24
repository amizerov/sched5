USE [msu_sched];
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

IF COL_LENGTH(N'dbo.Timetable', N'is_working') IS NULL
BEGIN
    ALTER TABLE dbo.Timetable
        ADD is_working BIT NOT NULL
            CONSTRAINT DF_Timetable_is_working DEFAULT (0);
END;
GO

IF COL_LENGTH(N'dbo.Timetable', N'working_selected_at') IS NULL
BEGIN
    ALTER TABLE dbo.Timetable
        ADD working_selected_at DATETIME2(0) NULL;
END;
GO

SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

;WITH FacultiesWithoutWorkingTimetable AS
(
    SELECT DISTINCT timetable.facultet_id
    FROM dbo.Timetable AS timetable
    WHERE timetable.status IN (N'draft', N'active')
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.Timetable AS selectedTimetable
          WHERE selectedTimetable.facultet_id = timetable.facultet_id
            AND selectedTimetable.is_working = 1
      )
),
RankedCandidates AS
(
    SELECT
        timetable.id,
        ROW_NUMBER() OVER
        (
            PARTITION BY timetable.facultet_id
            ORDER BY
                CASE timetable.status
                    WHEN N'draft' THEN 0
                    WHEN N'active' THEN 1
                    ELSE 2
                END,
                timetable.academic_year DESC,
                timetable.period_name DESC,
                timetable.id DESC
        ) AS row_number
    FROM dbo.Timetable AS timetable
    INNER JOIN FacultiesWithoutWorkingTimetable AS faculty
        ON faculty.facultet_id = timetable.facultet_id
    WHERE timetable.status IN (N'draft', N'active')
)
UPDATE timetable
SET
    timetable.is_working = 1,
    timetable.working_selected_at = SYSUTCDATETIME()
FROM dbo.Timetable AS timetable
INNER JOIN RankedCandidates AS candidate
    ON candidate.id = timetable.id
   AND candidate.row_number = 1;

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Timetable')
      AND name = N'UX_Timetable_one_working_per_faculty'
)
BEGIN
    CREATE UNIQUE INDEX UX_Timetable_one_working_per_faculty
        ON dbo.Timetable (facultet_id)
        WHERE is_working = 1;
END;

COMMIT TRANSACTION;

SELECT
    timetable.id,
    timetable.name,
    timetable.facultet_id,
    timetable.academic_year,
    timetable.period_name,
    timetable.status,
    timetable.is_working,
    timetable.working_selected_at
FROM dbo.Timetable AS timetable
WHERE timetable.is_working = 1
ORDER BY timetable.facultet_id;
