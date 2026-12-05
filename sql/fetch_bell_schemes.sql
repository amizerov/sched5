USE [msu_sched];
GO

DECLARE @include_usage BIT = 1;
DECLARE @facultet_id INT = NULL;

-- APP_QUERY_BEGIN
SELECT
    bs.id,
    LTRIM(RTRIM(ISNULL(bs.[Name], N''))) AS [name],
    bs.[Description] AS [description],
    bs.facultet_id,
    faculty.[Name] AS faculty_name,
    x.paraNum_id,
    pn.[Number] AS para_number,
    CONVERT(CHAR(5), x.startTime, 108) AS start_time,
    CONVERT(CHAR(5), x.endTime, 108) AS end_time,
    CASE WHEN @include_usage = 1 THEN (
        SELECT COUNT(*)
        FROM dbo.Series AS s
        WHERE s.bellSchema_id = bs.id
    ) ELSE 0 END AS series_count,
    CASE WHEN @include_usage = 1 THEN (
        SELECT COUNT(*)
        FROM dbo.SeriesSlot AS ss
        WHERE ss.bellSchema_id = bs.id
    ) ELSE 0 END AS slot_count
FROM dbo.BellSchema AS bs
LEFT JOIN dbo.Facultet AS faculty ON faculty.id = bs.facultet_id
LEFT JOIN dbo.x_BellSchema_ParaNum AS x ON x.bellSchema_id = bs.id
LEFT JOIN dbo.ParaNum AS pn ON pn.id = x.paraNum_id
WHERE @facultet_id IS NULL OR bs.facultet_id = @facultet_id
ORDER BY bs.id, pn.[Number], x.paraNum_id;
