DECLARE @desired_series TABLE (series_id INT PRIMARY KEY);

INSERT INTO @desired_series (series_id)
SELECT DISTINCT TRY_CAST([value] AS INT)
FROM OPENJSON(@series_ids_json)
WHERE TRY_CAST([value] AS INT) IS NOT NULL;

SELECT
    xsa.series_id,
    a.id AS audience_id,
    COALESCE(
        NULLIF(LTRIM(RTRIM(a.[Name])), N''),
        NULLIF(LTRIM(RTRIM(a.[ShortName])), N'')
    ) AS audience_name,
    xsa.role_type
FROM msu_sched.dbo.x_Series_Audience AS xsa
INNER JOIN @desired_series AS ds ON ds.series_id = xsa.series_id
INNER JOIN msu_sched.dbo.Audience AS a ON a.id = xsa.audience_id
WHERE COALESCE(a.is_active, 1) = 1
ORDER BY
    xsa.series_id,
    CASE WHEN xsa.role_type = N'primary' THEN 0 ELSE 1 END,
    a.[Name];
