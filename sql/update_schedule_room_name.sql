IF COL_LENGTH('msu_sched.dbo.Schedule', 'room_name') IS NULL
BEGIN
    EXEC(N'
        ALTER TABLE msu_sched.dbo.Schedule
            ADD room_name nvarchar(200) NULL;
    ');
END;

EXEC(N'
    UPDATE sc
    SET room_name = ss.room_name
    FROM msu_sched.dbo.Schedule sc
    JOIN msu_sched.dbo.SeriesSlot ss
      ON ss.series_id = sc.series_id
     AND ss.room_id = sc.room_id
     AND ss.room_name IS NOT NULL
     AND LTRIM(RTRIM(ss.room_name)) <> N''''
    WHERE sc.room_name IS NULL
       OR LTRIM(RTRIM(sc.room_name)) = N'''';
');

SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
FROM msu_sched.INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'dbo'
  AND TABLE_NAME = 'Schedule'
  AND COLUMN_NAME = 'room_name';
