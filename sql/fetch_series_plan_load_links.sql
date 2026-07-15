SET NOCOUNT ON;

SELECT
    link.series_id,
    s.subplan_id AS series_sub_plan_id,
    link.nfirm,
    link.educ_plan_id,
    link.sub_plan_id,
    link.comp_term_id,
    link.subject_id,
    link.class_type_id,
    link.year_enter,
    link.num_term,
    link.hours_per_week,
    link.weeks_count,
    link.audience_id,
    link_stats.linked_sub_plan_count
FROM dbo.x_Series_PlanLoad AS link
INNER JOIN dbo.Series AS s ON s.id = link.series_id
INNER JOIN (
    SELECT
        series_id,
        COUNT(DISTINCT sub_plan_id) AS linked_sub_plan_count
    FROM dbo.x_Series_PlanLoad
    GROUP BY series_id
) AS link_stats ON link_stats.series_id = link.series_id
WHERE s.timetable_id = @timetable_id
  AND link.educ_plan_id = @educ_plan_id
  AND link.sub_plan_id = @sub_plan_id;
