USE [msu_sched];
GO

DECLARE @timetable_id INT = 2204;
DECLARE @profile_id INT = NULL;

-- APP_QUERY_BEGIN
SELECT
    profile.id,
    profile.timetable_id,
    profile.[name],
    profile.education_level_id,
    educationLevel.[name] AS education_level_name,
    profile.course_no,
    profile.education_form_id,
    educationForm.Name_Form_Educ AS education_form_name,
    profile.default_bell_schema_id,
    defaultSchema.[Name] AS default_bell_schema_name,
    profile.row_version,
    profileDay.day_of_week,
    profileDay.bell_schema_id AS day_bell_schema_id,
    daySchema.[Name] AS day_bell_schema_name
FROM dbo.TimetableTimeProfile AS profile
LEFT JOIN dbo.Educ_Level AS educationLevel
  ON educationLevel.id = profile.education_level_id
LEFT JOIN NewStud.dbo.Form_Education AS educationForm
  ON educationForm.PrK_Form_Educ = profile.education_form_id
LEFT JOIN dbo.BellSchema AS defaultSchema
  ON defaultSchema.id = profile.default_bell_schema_id
LEFT JOIN dbo.TimetableTimeProfileDay AS profileDay
  ON profileDay.profile_id = profile.id
LEFT JOIN dbo.BellSchema AS daySchema
  ON daySchema.id = profileDay.bell_schema_id
WHERE profile.timetable_id = @timetable_id
  AND (@profile_id IS NULL OR profile.id = @profile_id)
ORDER BY
    CASE WHEN profile.education_level_id IS NULL THEN 0 ELSE 1 END,
    educationLevel.[name],
    profile.course_no,
    educationForm.Name_Form_Educ,
    profile.id,
    profileDay.day_of_week;
