/*
  Run in NewStud.

  DECLARE @faculty_nfirm INT = 270;
  DECLARE @timetable_id INT = 2204;
  DECLARE @education_level_id INT = 1;
  DECLARE @education_form_id INT = 1;
  DECLARE @course_no INT = 1;
*/
-- APP_QUERY_START
SELECT
  ap.plan_id,
  COALESCE(NULLIF(LTRIM(RTRIM(ep.Name_Plan)), N''), CONVERT(NVARCHAR(30), ap.plan_id)) AS plan_name
FROM msu_sched.dbo.Schedule AS sc
INNER JOIN msu_sched.dbo.Series AS s ON s.id = sc.series_id
INNER JOIN msu_sched.dbo.Timetable AS t ON t.id = s.timetable_id
INNER JOIN msu_sched.dbo.Facultet AS f ON f.id = t.facultet_id
INNER JOIN msu_sched.dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
INNER JOIN msu_sched.dbo.Audience AS a ON a.id = xsa.audience_id
INNER JOIN msu_sched.dbo.AudiencePlan AS ap
  ON ap.audience_id = a.id
 AND ap.nfirm = @faculty_nfirm
LEFT JOIN dbo.Educ_Plan AS ep
  ON ep.NFirm = ap.nfirm
 AND ep.PrK_Plan = ap.plan_id
WHERE f.NFirm = @faculty_nfirm
  AND t.id = @timetable_id
  AND a.education_level_id = @education_level_id
  AND a.education_form_id = @education_form_id
  AND a.course_no = @course_no
  AND ISNULL(a.is_active, 1) = 1
  AND ISNULL(sc.is_cancelled, 0) = 0
GROUP BY ap.plan_id, ep.Name_Plan
ORDER BY COALESCE(NULLIF(LTRIM(RTRIM(ep.Name_Plan)), N''), CONVERT(NVARCHAR(30), ap.plan_id)), ap.plan_id;
