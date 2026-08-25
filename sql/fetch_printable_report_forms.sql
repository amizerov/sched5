/*
  DECLARE @faculty_nfirm INT = 270;
  DECLARE @timetable_id INT = 2204;
  DECLARE @education_level_id INT = 1;
*/
-- APP_QUERY_START
SELECT
  a.education_form_id AS form_id,
  COALESCE(NULLIF(LTRIM(RTRIM(ef.[name])), N''), CONVERT(NVARCHAR(30), a.education_form_id)) AS form_name
FROM dbo.Schedule AS sc
INNER JOIN dbo.Series AS s ON s.id = sc.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
INNER JOIN dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
INNER JOIN dbo.Audience AS a ON a.id = xsa.audience_id
LEFT JOIN dbo.Educ_Form AS ef ON ef.id = a.education_form_id
WHERE f.NFirm = @faculty_nfirm
  AND t.id = @timetable_id
  AND a.education_level_id = @education_level_id
  AND a.education_form_id IS NOT NULL
  AND ISNULL(a.is_active, 1) = 1
  AND ISNULL(sc.is_cancelled, 0) = 0
GROUP BY a.education_form_id, ef.[name]
ORDER BY COALESCE(NULLIF(LTRIM(RTRIM(ef.[name])), N''), CONVERT(NVARCHAR(30), a.education_form_id)), a.education_form_id;
