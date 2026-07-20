SET NOCOUNT ON;

SELECT
    a.id,
    match_score =
          CASE WHEN a.faculty_id = @faculty_id THEN 32 ELSE 0 END
        + CASE WHEN a.timetable_id = @timetable_id THEN 16 ELSE 0 END
        + CASE WHEN EXISTS (SELECT 1 FROM dbo.AudiencePlan ap WHERE ap.audience_id = a.id AND ap.plan_id = @educ_plan_id) THEN 8 ELSE 0 END
        + CASE WHEN EXISTS (SELECT 1 FROM dbo.AudienceSubplan asp WHERE asp.audience_id = a.id AND asp.subplan_id = @sub_plan_id) THEN 4 ELSE 0 END
        + CASE WHEN a.num_term = @num_term THEN 2 ELSE 0 END
        + CASE WHEN a.year_enter = @year_enter THEN 1 ELSE 0 END
FROM dbo.Audience AS a
WHERE COALESCE(a.is_active, 1) = 1
  AND (a.faculty_id = @faculty_id OR a.faculty_id IS NULL)
  AND (a.timetable_id = @timetable_id OR a.timetable_id IS NULL)
  AND EXISTS (SELECT 1 FROM dbo.AudiencePlan ap WHERE ap.audience_id = a.id AND ap.plan_id = @educ_plan_id)
  AND EXISTS (SELECT 1 FROM dbo.AudienceSubplan asp WHERE asp.audience_id = a.id AND asp.subplan_id = @sub_plan_id)
  AND (a.num_term = @num_term OR a.num_term IS NULL)
  AND (a.year_enter = @year_enter OR a.year_enter IS NULL)
ORDER BY
    match_score DESC,
    a.id;
