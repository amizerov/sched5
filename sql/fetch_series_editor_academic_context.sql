/*
  DECLARE @series_id INT = 1708;
  DECLARE @stored_subplan_id INT = NULL; -- Series.subplan_id, если колонка существует
  DECLARE @stored_course INT = 1;      -- Series.kurs
  DECLARE @stored_form_id INT = NULL;  -- Series.form_educ_id, если колонка существует
*/
SELECT
    faculty.NFirm AS faculty_nfirm,
    NULLIF(LTRIM(RTRIM(plan_row.Name_Plan)), N'') AS plan_name,
    COALESCE(saved_subplan.PrK_Sub_Plan, linked_subplan.PrK_Sub_Plan) AS subplan_id,
    NULLIF(LTRIM(RTRIM(COALESCE(saved_subplan.Sub_Plan_Name, linked_subplan.Sub_Plan_Name))), N'') AS subplan_name,
    COALESCE(@stored_course, linked_context.course_number) AS course_number,
    COALESCE(@stored_form_id, plan_row.Fk_Form_Educ) AS form_id,
    COALESCE(form_ref.[name], form_source.Name_Form_Educ) AS form_name
FROM msu_sched.dbo.Series AS series
INNER JOIN msu_sched.dbo.Timetable AS timetable ON timetable.id = series.timetable_id
INNER JOIN msu_sched.dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
LEFT JOIN NewStud.dbo.Educ_Plan AS plan_row
    ON plan_row.NFirm = faculty.NFirm AND plan_row.PrK_Plan = series.educplan_id
LEFT JOIN NewStud.dbo.Sub_Plan AS saved_subplan
    ON saved_subplan.NFirm = faculty.NFirm
   AND saved_subplan.FK_Plan = series.educplan_id
   AND saved_subplan.PrK_Sub_Plan = @stored_subplan_id
OUTER APPLY
(
    SELECT
        CASE WHEN MIN(link.sub_plan_id) = MAX(link.sub_plan_id) THEN MIN(link.sub_plan_id) END AS subplan_id,
        CASE WHEN MIN((link.num_term + 1) / 2) = MAX((link.num_term + 1) / 2)
             THEN MIN((link.num_term + 1) / 2) END AS course_number
    FROM msu_sched.dbo.x_Series_PlanLoad AS link
    WHERE link.series_id = series.id
      AND link.nfirm = faculty.NFirm
      AND link.educ_plan_id = series.educplan_id
) AS linked_context
LEFT JOIN NewStud.dbo.Sub_Plan AS linked_subplan
    ON linked_subplan.NFirm = faculty.NFirm
   AND linked_subplan.FK_Plan = series.educplan_id
   AND linked_subplan.PrK_Sub_Plan = linked_context.subplan_id
   AND NOT EXISTS
   (
       SELECT 1
       FROM msu_sched.dbo.x_Series_PlanLoad AS other_link
       WHERE other_link.series_id = series.id
         AND (other_link.nfirm <> faculty.NFirm OR other_link.educ_plan_id <> series.educplan_id)
   )
   AND NOT EXISTS
   (
       SELECT 1
       FROM msu_sched.dbo.x_Series_PlanLoad AS other_link
       WHERE other_link.series_id = series.id
         AND (other_link.nfirm <> faculty.NFirm OR other_link.educ_plan_id <> series.educplan_id)
   )
LEFT JOIN msu_sched.dbo.Educ_Form AS form_ref ON form_ref.id = COALESCE(@stored_form_id, plan_row.Fk_Form_Educ)
LEFT JOIN NewStud.dbo.Form_Education AS form_source
    ON form_source.PrK_Form_Educ = COALESCE(@stored_form_id, plan_row.Fk_Form_Educ)
WHERE series.id = @series_id;
