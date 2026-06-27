IF OBJECT_ID(N'msu_sched.dbo.SeriesSlot', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'start_week') IS NULL
    BEGIN
        ALTER TABLE msu_sched.dbo.SeriesSlot ADD start_week INT NULL;
    END;

    IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'end_week') IS NULL
    BEGIN
        ALTER TABLE msu_sched.dbo.SeriesSlot ADD end_week INT NULL;
    END;

    IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'skip_weeks') IS NULL
    BEGIN
        ALTER TABLE msu_sched.dbo.SeriesSlot ADD skip_weeks TINYINT NULL;
    END;

    IF COL_LENGTH(N'msu_sched.dbo.SeriesSlot', N'comment') IS NULL
    BEGIN
        ALTER TABLE msu_sched.dbo.SeriesSlot ADD [comment] NVARCHAR(500) NULL;
    END;
END;
GO

IF OBJECT_ID(N'msu_sched.dbo.SeriesSlot', N'U') IS NOT NULL
   AND OBJECT_ID(N'msu_sched.dbo.CK_SeriesSlot_Weeks', N'C') IS NULL
BEGIN
    ALTER TABLE msu_sched.dbo.SeriesSlot
    ADD CONSTRAINT CK_SeriesSlot_Weeks
    CHECK (
        (start_week IS NULL OR start_week >= 1)
        AND (end_week IS NULL OR end_week >= 1)
        AND (start_week IS NULL OR end_week IS NULL OR end_week >= start_week)
        AND (skip_weeks IS NULL OR skip_weeks BETWEEN 0 AND 4)
    );
END;
GO
