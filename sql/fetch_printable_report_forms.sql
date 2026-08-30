/*
  DECLARE @faculty_nfirm INT = 270;
  DECLARE @timetable_id INT = 2204;
  DECLARE @education_level_id INT = 1;
*/
-- APP_QUERY_START
;WITH AudienceTree AS
(
  SELECT
    xsa.schedule_id,
    xsa.audience_id,
    CAST(N',' + CONVERT(NVARCHAR(20), xsa.audience_id) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM dbo.x_Schedule_Audience AS xsa

  UNION ALL

  SELECT
    tree.schedule_id,
    part.child_audience_id,
    CAST(tree.visited_path + CONVERT(NVARCHAR(20), part.child_audience_id) + N',' AS NVARCHAR(MAX))
  FROM AudienceTree AS tree
  INNER JOIN dbo.AudiencePart AS part ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CONVERT(NVARCHAR(20), part.child_audience_id) + N',', tree.visited_path) = 0
)
SELECT
  a.education_form_id AS form_id,
  COALESCE(NULLIF(LTRIM(RTRIM(ef.[name])), N''), CONVERT(NVARCHAR(30), a.education_form_id)) AS form_name
FROM dbo.Schedule AS sc
INNER JOIN dbo.Series AS s ON s.id = sc.series_id
INNER JOIN dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN dbo.Facultet AS f ON f.id = t.facultet_id
INNER JOIN AudienceTree AS tree ON tree.schedule_id = sc.id
INNER JOIN dbo.Audience AS a ON a.id = tree.audience_id
LEFT JOIN dbo.Educ_Form AS ef ON ef.id = a.education_form_id
WHERE f.NFirm = @faculty_nfirm
  AND t.id = @timetable_id
  AND a.education_level_id = @education_level_id
  AND a.education_form_id IS NOT NULL
  AND ISNULL(a.is_active, 1) = 1
  AND ISNULL(sc.is_cancelled, 0) = 0
GROUP BY a.education_form_id, ef.[name]
ORDER BY COALESCE(NULLIF(LTRIM(RTRIM(ef.[name])), N''), CONVERT(NVARCHAR(30), a.education_form_id)), a.education_form_id
OPTION (MAXRECURSION 50);
