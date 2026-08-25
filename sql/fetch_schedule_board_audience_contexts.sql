/*
  Run in NewStud.

  DECLARE @faculty_nfirm int = 270;
  DECLARE @timetable_id int = 2204;
*/
-- APP_QUERY_BEGIN
SET NOCOUNT ON;

;WITH RelevantAudience AS
(
    SELECT DISTINCT link.audience_id
    FROM msu_sched.dbo.Schedule AS schedule
    INNER JOIN msu_sched.dbo.Series AS series ON series.id = schedule.series_id
    INNER JOIN msu_sched.dbo.x_Schedule_Audience AS link ON link.schedule_id = schedule.id
    INNER JOIN msu_sched.dbo.Timetable AS timetable ON timetable.id = series.timetable_id
    INNER JOIN msu_sched.dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
    WHERE timetable.id = @timetable_id
      AND faculty.NFirm = @faculty_nfirm
      AND ISNULL(schedule.is_cancelled, 0) = 0

    UNION

    SELECT DISTINCT link.audience_id
    FROM msu_sched.dbo.Series AS series
    INNER JOIN msu_sched.dbo.x_Series_Audience AS link ON link.series_id = series.id
    INNER JOIN msu_sched.dbo.Timetable AS timetable ON timetable.id = series.timetable_id
    INNER JOIN msu_sched.dbo.Facultet AS faculty ON faculty.id = timetable.facultet_id
    WHERE timetable.id = @timetable_id
      AND faculty.NFirm = @faculty_nfirm
)
SELECT DISTINCT
    audience.id AS audience_id,
    audience.education_level_id,
    education_level.[name] AS education_level_name,
    audience.education_form_id,
    education_form.[name] AS education_form_name,
    audience.course_no,
    audience_plan.plan_id AS educ_plan_id,
    educ_plan.Name_Plan AS educ_plan_name
FROM RelevantAudience AS relevant
INNER JOIN msu_sched.dbo.Audience AS audience ON audience.id = relevant.audience_id
LEFT JOIN msu_sched.dbo.Educ_Level AS education_level ON education_level.id = audience.education_level_id
LEFT JOIN msu_sched.dbo.Educ_Form AS education_form ON education_form.id = audience.education_form_id
LEFT JOIN msu_sched.dbo.AudiencePlan AS audience_plan
    ON audience_plan.audience_id = audience.id
   AND audience_plan.nfirm = @faculty_nfirm
LEFT JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.NFirm = audience_plan.nfirm
   AND educ_plan.PrK_Plan = audience_plan.plan_id
WHERE ISNULL(audience.is_active, 1) = 1
ORDER BY audience.id, audience_plan.plan_id;
