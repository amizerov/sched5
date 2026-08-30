USE [msu_sched];
GO

IF COL_LENGTH(N'dbo.Series', N'weeks_count') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD weeks_count INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'start_date') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD start_date DATE NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'end_date') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD end_date DATE NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'week_parity') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD week_parity TINYINT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'start_week') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD start_week INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'skip_weeks') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD skip_weeks TINYINT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'kurs') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD kurs INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'type_business_id') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD type_business_id INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'educ_year_start') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD educ_year_start INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'subplan_id') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD subplan_id INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'room_id') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD room_id INT NULL;
END
GO

IF COL_LENGTH(N'dbo.Series', N'room_name') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD room_name NVARCHAR(200) NULL;
END
GO

IF OBJECT_ID(N'dbo.Room', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.FK_Series_Room', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.Series WITH CHECK
    ADD CONSTRAINT FK_Series_Room FOREIGN KEY (room_id) REFERENCES dbo.Room(id);
END
GO

IF COL_LENGTH(N'dbo.Series', N'bellSchema_id') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD bellSchema_id INT NULL;
END
ELSE IF EXISTS (
    SELECT 1
    FROM sys.columns c
    JOIN sys.tables t ON t.object_id = c.object_id
    JOIN sys.types ty ON ty.user_type_id = c.user_type_id
    WHERE t.name = N'Series'
      AND c.name = N'bellSchema_id'
      AND ty.name <> N'int'
)
BEGIN
    ALTER TABLE dbo.Series ADD bellSchema_id_new INT NULL;

    EXEC(N'UPDATE dbo.Series SET bellSchema_id_new = ISNULL(TRY_CONVERT(INT, bellSchema_id), 1);');

    ALTER TABLE dbo.Series DROP COLUMN bellSchema_id;
    EXEC sp_rename N'dbo.Series.bellSchema_id_new', N'bellSchema_id', N'COLUMN';
END
GO

IF COL_LENGTH(N'dbo.Series', N'updated_at') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD updated_at DATETIME2(0) NULL;
END
GO

UPDATE dbo.Series
SET week_parity = ISNULL(week_parity, 0)
WHERE COL_LENGTH(N'dbo.Series', N'week_parity') IS NOT NULL
  AND week_parity IS NULL;
GO

UPDATE dbo.Series
SET start_week = CASE ISNULL(week_parity, 0)
        WHEN 2 THEN 2
        ELSE 1
END
WHERE COL_LENGTH(N'dbo.Series', N'start_week') IS NOT NULL
    AND start_week IS NULL;
GO

UPDATE dbo.Series
SET skip_weeks = CASE WHEN ISNULL(week_parity, 0) IN (1, 2) THEN 1 ELSE 0 END
WHERE COL_LENGTH(N'dbo.Series', N'skip_weeks') IS NOT NULL
    AND skip_weeks IS NULL;
GO

IF COL_LENGTH(N'dbo.Series', N'week_parity') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.default_constraints dc
       JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
       JOIN sys.tables t ON t.object_id = c.object_id
       WHERE t.name = N'Series'
         AND c.name = N'week_parity'
   )
BEGIN
    ALTER TABLE dbo.Series ADD CONSTRAINT DF_Series_week_parity DEFAULT (0) FOR week_parity;
END
GO

IF COL_LENGTH(N'dbo.Series', N'start_week') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.default_constraints dc
       JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
       JOIN sys.tables t ON t.object_id = c.object_id
       WHERE t.name = N'Series'
         AND c.name = N'start_week'
   )
BEGIN
    ALTER TABLE dbo.Series ADD CONSTRAINT DF_Series_start_week DEFAULT (1) FOR start_week;
END
GO

IF COL_LENGTH(N'dbo.Series', N'skip_weeks') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.default_constraints dc
       JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
       JOIN sys.tables t ON t.object_id = c.object_id
       WHERE t.name = N'Series'
         AND c.name = N'skip_weeks'
   )
BEGIN
    ALTER TABLE dbo.Series ADD CONSTRAINT DF_Series_skip_weeks DEFAULT (0) FOR skip_weeks;
END
GO

IF COL_LENGTH(N'dbo.Series', N'week_parity') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.check_constraints
       WHERE name = N'CK_Series_week_parity'
   )
BEGIN
    ALTER TABLE dbo.Series WITH CHECK
    ADD CONSTRAINT CK_Series_week_parity CHECK (week_parity IN (0, 1, 2));
END
GO

IF COL_LENGTH(N'dbo.Series', N'start_week') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.check_constraints
       WHERE name = N'CK_Series_start_week'
   )
BEGIN
    ALTER TABLE dbo.Series WITH CHECK
    ADD CONSTRAINT CK_Series_start_week CHECK (start_week >= 1);
END
GO

IF COL_LENGTH(N'dbo.Series', N'skip_weeks') IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
       FROM sys.check_constraints
       WHERE name = N'CK_Series_skip_weeks'
   )
BEGIN
    ALTER TABLE dbo.Series WITH CHECK
    ADD CONSTRAINT CK_Series_skip_weeks CHECK (skip_weeks BETWEEN 0 AND 4);
END
GO

IF EXISTS (SELECT 1 FROM dbo.BellSchema WHERE id = 1)
BEGIN
    UPDATE dbo.Series
    SET bellSchema_id = ISNULL(bellSchema_id, 1)
    WHERE bellSchema_id IS NULL;

    IF EXISTS (
        SELECT 1
        FROM sys.columns c
        JOIN sys.tables t ON t.object_id = c.object_id
        WHERE t.name = N'Series'
          AND c.name = N'bellSchema_id'
          AND c.is_nullable = 1
    )
    BEGIN
        ALTER TABLE dbo.Series ALTER COLUMN bellSchema_id INT NOT NULL;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.default_constraints dc
        JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
        JOIN sys.tables t ON t.object_id = c.object_id
        WHERE t.name = N'Series'
          AND c.name = N'bellSchema_id'
    )
    BEGIN
        ALTER TABLE dbo.Series ADD CONSTRAINT DF_Series_bellSchema_id DEFAULT (1) FOR bellSchema_id;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_keys
        WHERE name = N'FK_Series_BellSchema'
    )
    BEGIN
        ALTER TABLE dbo.Series WITH CHECK
        ADD CONSTRAINT FK_Series_BellSchema FOREIGN KEY (bellSchema_id) REFERENCES dbo.BellSchema(id);
    END
END
GO

IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 1)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (1, 1);
IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 2)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (2, 2);
IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 3)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (3, 3);
IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 4)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (4, 4);
IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 5)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (5, 5);
IF NOT EXISTS (SELECT 1 FROM dbo.ParaNum WHERE id = 6)
    INSERT INTO dbo.ParaNum (id, Number) VALUES (6, 6);
GO

IF EXISTS (SELECT 1 FROM dbo.BellSchema WHERE id = 1)
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 1)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (1, 1, '19000101 08:30:00', '19000101 10:00:00');
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 2)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (2, 1, '19000101 10:15:00', '19000101 11:45:00');
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 3)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (3, 1, '19000101 12:00:00', '19000101 13:30:00');
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 4)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (4, 1, '19000101 14:15:00', '19000101 15:45:00');
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 5)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (5, 1, '19000101 16:00:00', '19000101 17:30:00');
    IF NOT EXISTS (SELECT 1 FROM dbo.x_BellSchema_ParaNum WHERE bellSchema_id = 1 AND paraNum_id = 6)
        INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime) VALUES (6, 1, '19000101 17:45:00', '19000101 19:15:00');
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SeriesSlot
    (
        id INT IDENTITY(1,1) NOT NULL,
        series_id INT NOT NULL,
        day_of_week TINYINT NOT NULL,
        slot_index TINYINT NOT NULL,
        paraNum_id INT NULL,
        para_num INT NULL,
        time_override BIT NULL,
        start_time TIME(0) NOT NULL,
        end_time TIME(0) NOT NULL,
        room_id INT NULL,
        room_name NVARCHAR(200) NULL,
        bellSchema_id INT NOT NULL CONSTRAINT DF_SeriesSlot_bellSchema_id DEFAULT (1),
        start_week INT NULL,
        end_week INT NULL,
        skip_weeks TINYINT NULL,
        [comment] NVARCHAR(500) NULL,
        academic_hours DECIMAL(8, 2) NULL,
        is_active BIT NOT NULL CONSTRAINT DF_SeriesSlot_is_active DEFAULT (1),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_SeriesSlot_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_SeriesSlot_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_SeriesSlot PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_SeriesSlot_Series FOREIGN KEY (series_id) REFERENCES dbo.Series(id) ON DELETE CASCADE,
        CONSTRAINT FK_SeriesSlot_ParaNum FOREIGN KEY (paraNum_id) REFERENCES dbo.ParaNum(id),
        CONSTRAINT FK_SeriesSlot_BellSchema FOREIGN KEY (bellSchema_id) REFERENCES dbo.BellSchema(id),
        CONSTRAINT CK_SeriesSlot_Day CHECK (day_of_week BETWEEN 0 AND 5),
        CONSTRAINT CK_SeriesSlot_Slot CHECK (slot_index BETWEEN 0 AND 5),
        CONSTRAINT CK_SeriesSlot_Weeks CHECK (
            (start_week IS NULL OR start_week >= 1)
            AND (end_week IS NULL OR end_week >= 1)
            AND (start_week IS NULL OR end_week IS NULL OR end_week >= start_week)
            AND (skip_weeks IS NULL OR skip_weeks BETWEEN 0 AND 4)
        )
    );
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
BEGIN
    IF COL_LENGTH(N'dbo.SeriesSlot', N'start_week') IS NULL
    BEGIN
        ALTER TABLE dbo.SeriesSlot ADD start_week INT NULL;
    END;

    IF COL_LENGTH(N'dbo.SeriesSlot', N'end_week') IS NULL
    BEGIN
        ALTER TABLE dbo.SeriesSlot ADD end_week INT NULL;
    END;

    IF COL_LENGTH(N'dbo.SeriesSlot', N'skip_weeks') IS NULL
    BEGIN
        ALTER TABLE dbo.SeriesSlot ADD skip_weeks TINYINT NULL;
    END;

    IF COL_LENGTH(N'dbo.SeriesSlot', N'comment') IS NULL
    BEGIN
        ALTER TABLE dbo.SeriesSlot ADD [comment] NVARCHAR(500) NULL;
    END;
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.CK_SeriesSlot_Weeks', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot WITH CHECK
    ADD CONSTRAINT CK_SeriesSlot_Weeks
    CHECK (
        (start_week IS NULL OR start_week >= 1)
        AND (end_week IS NULL OR end_week >= 1)
        AND (start_week IS NULL OR end_week IS NULL OR end_week >= start_week)
        AND (skip_weeks IS NULL OR skip_weeks BETWEEN 0 AND 4)
    );
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SeriesSlot', N'paraNum_id') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot ADD paraNum_id INT NULL;
    UPDATE dbo.SeriesSlot
    SET paraNum_id = ISNULL(NULLIF(para_num, 0), slot_index + 1)
    WHERE paraNum_id IS NULL;
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.SeriesSlot', N'academic_hours') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot ADD academic_hours DECIMAL(8, 2) NULL;
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.CK_SeriesSlot_AcademicHours', N'C') IS NULL
BEGIN
    ALTER TABLE dbo.SeriesSlot WITH CHECK
    ADD CONSTRAINT CK_SeriesSlot_AcademicHours
    CHECK (academic_hours IS NULL OR academic_hours > 0);
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL AND COL_LENGTH(N'dbo.SeriesSlot', N'bellSchema_id') IS NOT NULL
   AND EXISTS (
        SELECT 1
        FROM sys.columns c
        JOIN sys.tables t ON t.object_id = c.object_id
        JOIN sys.types ty ON ty.user_type_id = c.user_type_id
        WHERE t.name = N'SeriesSlot'
          AND c.name = N'bellSchema_id'
          AND ty.name <> N'int'
   )
BEGIN
    ALTER TABLE dbo.SeriesSlot ADD bellSchema_id_new INT NULL;
    EXEC(N'UPDATE dbo.SeriesSlot SET bellSchema_id_new = ISNULL(TRY_CONVERT(INT, bellSchema_id), 1);');
    ALTER TABLE dbo.SeriesSlot DROP COLUMN bellSchema_id;
    EXEC sp_rename N'dbo.SeriesSlot.bellSchema_id_new', N'bellSchema_id', N'COLUMN';
END
GO

IF OBJECT_ID(N'dbo.SeriesSlot', N'U') IS NOT NULL
BEGIN
    UPDATE dbo.SeriesSlot
    SET bellSchema_id = ISNULL(bellSchema_id, 1)
    WHERE bellSchema_id IS NULL;

    IF EXISTS (
        SELECT 1
        FROM sys.columns c
        JOIN sys.tables t ON t.object_id = c.object_id
        WHERE t.name = N'SeriesSlot'
          AND c.name = N'bellSchema_id'
          AND c.is_nullable = 1
    )
    BEGIN
        ALTER TABLE dbo.SeriesSlot ALTER COLUMN bellSchema_id INT NOT NULL;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.default_constraints dc
        JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
        JOIN sys.tables t ON t.object_id = c.object_id
        WHERE t.name = N'SeriesSlot'
          AND c.name = N'bellSchema_id'
    )
    BEGIN
        ALTER TABLE dbo.SeriesSlot ADD CONSTRAINT DF_SeriesSlot_bellSchema_id DEFAULT (1) FOR bellSchema_id;
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_keys
        WHERE name = N'FK_SeriesSlot_ParaNum'
    )
    BEGIN
        ALTER TABLE dbo.SeriesSlot WITH CHECK
        ADD CONSTRAINT FK_SeriesSlot_ParaNum FOREIGN KEY (paraNum_id) REFERENCES dbo.ParaNum(id);
    END

    IF NOT EXISTS (
        SELECT 1
        FROM sys.foreign_keys
        WHERE name = N'FK_SeriesSlot_BellSchema'
    )
    BEGIN
        ALTER TABLE dbo.SeriesSlot WITH CHECK
        ADD CONSTRAINT FK_SeriesSlot_BellSchema FOREIGN KEY (bellSchema_id) REFERENCES dbo.BellSchema(id);
    END
END
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.SeriesSlot')
      AND name = N'UX_SeriesSlot_series_day_slot'
)
BEGIN
    CREATE UNIQUE INDEX UX_SeriesSlot_series_day_slot
        ON dbo.SeriesSlot(series_id, day_of_week, slot_index)
        WHERE is_active = 1;
END
GO
