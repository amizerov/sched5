IF COL_LENGTH('msu_sched.dbo.Schedule', 'is_manual_override') IS NULL
BEGIN
    EXEC(N'
        ALTER TABLE msu_sched.dbo.Schedule
            ADD is_manual_override bit NOT NULL
                CONSTRAINT DF_Schedule_is_manual_override DEFAULT (0);
    ');
END;

IF COL_LENGTH('msu_sched.dbo.Schedule', 'manual_override_mask') IS NULL
BEGIN
    EXEC(N'
        ALTER TABLE msu_sched.dbo.Schedule
            ADD manual_override_mask int NOT NULL
                CONSTRAINT DF_Schedule_manual_override_mask DEFAULT (0);
    ');
END;

IF COL_LENGTH('msu_sched.dbo.Schedule', 'manual_override_at') IS NULL
BEGIN
    EXEC(N'
        ALTER TABLE msu_sched.dbo.Schedule
            ADD manual_override_at datetime2 NULL;
    ');
END;

EXEC(N'
    UPDATE msu_sched.dbo.Schedule
    SET is_manual_override = ISNULL(is_manual_override, 0),
        manual_override_mask = ISNULL(manual_override_mask, 0);
');

SELECT
    COLUMN_NAME,
    DATA_TYPE,
    IS_NULLABLE
FROM msu_sched.INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'dbo'
  AND TABLE_NAME = 'Schedule'
  AND COLUMN_NAME IN ('is_manual_override', 'manual_override_mask', 'manual_override_at')
ORDER BY COLUMN_NAME;
