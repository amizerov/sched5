SET NOCOUNT ON;

SELECT
    s.subject_id,
    s.classType_id AS class_type_id,
    s.hoursLoad AS hours_per_week,
    s.weeks_count,
    COUNT(DISTINCT s.id) AS compatible_count
FROM dbo.Series AS s
WHERE s.timetable_id = @timetable_id
  AND s.educplan_id = @educ_plan_id
  AND s.educ_year_start = @academic_year_start
  AND s.kurs = @kurs
  AND (@type_business_id IS NULL OR s.type_business_id = @type_business_id)
  AND (s.subplan_id IS NULL OR s.subplan_id <> @sub_plan_id)
  AND NOT EXISTS
  (
      SELECT 1
      FROM dbo.x_Series_PlanLoad AS linked
      WHERE linked.series_id = s.id
        AND linked.nfirm = @nfirm
        AND linked.sub_plan_id = @sub_plan_id
  )
GROUP BY
    s.subject_id,
    s.classType_id,
    s.hoursLoad,
    s.weeks_count;
