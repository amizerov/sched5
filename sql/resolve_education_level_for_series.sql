-- Read-only sources for the canonical Series education-level resolver.
-- @series_id INT
SELECT
    series_row.id AS series_id,
    series_row.timetable_id,
    CASE WHEN timetable.id IS NULL THEN 0 ELSE 1 END AS timetable_exists,
    series_row.kurs AS series_course_no,
    series_row.educ_year_start,
    timetable.academic_year,
    series_row.educplan_id AS fallback_educ_plan_id,
    plan_load.educ_plan_id AS plan_load_educ_plan_id,
    plan_load.year_enter AS plan_load_year_enter
FROM msu_sched.dbo.Series AS series_row
LEFT JOIN msu_sched.dbo.Timetable AS timetable
  ON timetable.id = series_row.timetable_id
LEFT JOIN msu_sched.dbo.x_Series_PlanLoad AS plan_load
  ON plan_load.series_id = series_row.id
WHERE series_row.id = @series_id
ORDER BY plan_load.educ_plan_id;
