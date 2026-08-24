USE [msu_sched];
GO

-- APP_QUERY_BEGIN
SELECT id, [name]
FROM dbo.Educ_Level
ORDER BY [name], id;

SELECT id, [Name] AS [name]
FROM dbo.BellSchema
ORDER BY [Name], id;

