USE [msu_sched];
GO

DECLARE @profile_id INT = 1;

-- APP_QUERY_BEGIN
SELECT id, timetable_id, row_version
FROM dbo.TimetableTimeProfile
WHERE id = @profile_id;

