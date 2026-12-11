-- Read-only sources for the canonical Series education-level resolver.
-- @series_id INT
SELECT
    series_row.id AS series_id,
    series_row.educplan_id AS fallback_educ_plan_id,
    faculty.NFirm AS fallback_nfirm,
    plan_load.educ_plan_id AS plan_load_educ_plan_id,
    plan_load.nfirm AS plan_load_nfirm
FROM msu_sched.dbo.Series AS series_row
LEFT JOIN msu_sched.dbo.Timetable AS timetable ON timetable.id = series_row.timetable_id
LEFT JOIN msu_sched.dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
LEFT JOIN msu_sched.dbo.x_Series_PlanLoad AS plan_load
  ON plan_load.series_id = series_row.id
WHERE series_row.id = @series_id
ORDER BY plan_load.educ_plan_id;
