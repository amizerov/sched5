USE [msu_sched];
GO

DECLARE @profile_id INT = 1;
DECLARE @day_of_week TINYINT = 0;

-- APP_QUERY_BEGIN
IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NULL
   OR OBJECT_ID(N'dbo.TimetableTimeProfileDay', N'U') IS NULL
BEGIN
    SELECT
        CAST(NULL AS INT) AS profile_id,
        CAST(0 AS BIT) AS profile_found,
        CAST(0 AS BIT) AS has_day_row,
        CAST(NULL AS INT) AS day_bell_schema_id,
        CAST(NULL AS INT) AS default_bell_schema_id,
        CAST(NULL AS INT) AS effective_bell_schema_id,
        CAST(NULL AS NVARCHAR(255)) AS bell_schema_name,
        CAST(NULL AS INT) AS para_num_id,
        CAST(NULL AS INT) AS para_num,
        CAST(NULL AS CHAR(5)) AS start_time,
        CAST(NULL AS CHAR(5)) AS end_time
    WHERE 1 = 0;
    RETURN;
END;

SELECT
    profile.id AS profile_id,
    CAST(1 AS BIT) AS profile_found,
    CASE WHEN profileDay.profile_id IS NULL THEN CAST(0 AS BIT) ELSE CAST(1 AS BIT) END AS has_day_row,
    profileDay.bell_schema_id AS day_bell_schema_id,
    profile.default_bell_schema_id,
    effectiveSchema.id AS effective_bell_schema_id,
    effectiveSchema.[Name] AS bell_schema_name,
    bellSlot.paraNum_id AS para_num_id,
    paraNum.[Number] AS para_num,
    CONVERT(CHAR(5), bellSlot.startTime, 108) AS start_time,
    CONVERT(CHAR(5), bellSlot.endTime, 108) AS end_time
FROM dbo.TimetableTimeProfile AS profile
LEFT JOIN dbo.TimetableTimeProfileDay AS profileDay
  ON profileDay.profile_id = profile.id
 AND profileDay.day_of_week = @day_of_week
LEFT JOIN dbo.BellSchema AS effectiveSchema
  ON effectiveSchema.id = CASE
      WHEN profileDay.profile_id IS NOT NULL THEN profileDay.bell_schema_id
      ELSE profile.default_bell_schema_id
  END
LEFT JOIN dbo.x_BellSchema_ParaNum AS bellSlot
  ON bellSlot.bellSchema_id = effectiveSchema.id
LEFT JOIN dbo.ParaNum AS paraNum
  ON paraNum.id = bellSlot.paraNum_id
WHERE profile.id = @profile_id
ORDER BY paraNum.[Number], bellSlot.paraNum_id;
