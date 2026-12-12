-- DECLARE @series_id int = 1709, @timetable_id int = 2211, @nfirm int = 2,
--   @educ_plan_id int = 673, @year_enter int = 2026, @num_term int = 1;
SELECT TOP (1) faculty.Firm_Name AS faculty_name
FROM dbo.x_Series_PlanLoad AS link
INNER JOIN dbo.Series AS series ON series.id = link.series_id
LEFT JOIN NewStud.dbo.Firm AS faculty ON faculty.NFirm = link.nfirm
WHERE link.series_id = @series_id
  AND series.timetable_id = @timetable_id
  AND link.nfirm = @nfirm
  AND link.educ_plan_id = @educ_plan_id
  AND link.year_enter = @year_enter
  AND link.num_term = @num_term;
