USE [NewStud];
GO

DECLARE @education_form_id INT = 1;

-- APP_QUERY_BEGIN
SELECT
    CASE WHEN EXISTS
    (
        SELECT 1
        FROM dbo.Form_Education
        WHERE PrK_Form_Educ = @education_form_id
    ) THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS education_form_exists;
