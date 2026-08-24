USE [msu_sched];
GO

DECLARE @timetable_id INT = 2204;
DECLARE @education_level_id INT = 2;
DECLARE @course_no INT = 1;
DECLARE @education_form_id INT = 1;

-- APP_QUERY_BEGIN
IF OBJECT_ID(N'dbo.TimetableTimeProfile', N'U') IS NULL
BEGIN
    SELECT
        CAST(NULL AS INT) AS id,
        CAST(NULL AS INT) AS timetable_id,
        CAST(NULL AS NVARCHAR(255)) AS [name],
        CAST(NULL AS INT) AS education_level_id,
        CAST(NULL AS INT) AS course_no,
        CAST(NULL AS INT) AS education_form_id,
        CAST(NULL AS INT) AS default_bell_schema_id,
        CAST(NULL AS VARCHAR(18)) AS row_version,
        CAST(NULL AS VARCHAR(10)) AS profile_kind
    WHERE 1 = 0;
    RETURN;
END;

SELECT
    profile.id,
    profile.timetable_id,
    profile.[name],
    profile.education_level_id,
    profile.course_no,
    profile.education_form_id,
    profile.default_bell_schema_id,
    CONVERT(VARCHAR(18), profile.row_version, 1) AS row_version,
    CASE
        WHEN profile.education_level_id IS NULL
         AND profile.course_no IS NULL
         AND profile.education_form_id IS NULL THEN 'default'
        ELSE 'exact'
    END AS profile_kind
FROM dbo.TimetableTimeProfile AS profile
WHERE profile.timetable_id = @timetable_id
  AND
  (
      (
          @education_level_id IS NOT NULL
          AND @course_no IS NOT NULL
          AND @education_form_id IS NOT NULL
          AND profile.education_level_id = @education_level_id
          AND profile.course_no = @course_no
          AND profile.education_form_id = @education_form_id
      )
      OR
      (
          profile.education_level_id IS NULL
          AND profile.course_no IS NULL
          AND profile.education_form_id IS NULL
      )
  )
ORDER BY profile.id;
