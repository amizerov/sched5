USE [NewStud];
GO

-- APP_QUERY_BEGIN
SELECT PrK_Form_Educ AS id, Name_Form_Educ AS [name]
FROM dbo.Form_Education
ORDER BY Name_Form_Educ, PrK_Form_Educ;
