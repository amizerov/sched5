USE [msu_sched];
GO

DECLARE @timetable_id INT = 2204;
DECLARE @education_level_id INT = 2;
DECLARE @bell_schema_ids_xml NVARCHAR(MAX) = N'<ids><id value="1" /></ids>';

-- APP_QUERY_BEGIN
DECLARE @bell_schema_ids XML = CONVERT(XML, ISNULL(@bell_schema_ids_xml, N'<ids />'));

SELECT
    CASE WHEN EXISTS
    (
        SELECT 1 FROM dbo.Timetable WHERE id = @timetable_id
    ) THEN 1 ELSE 0 END AS timetable_exists,
    CASE WHEN @education_level_id IS NULL OR EXISTS
    (
        SELECT 1 FROM dbo.Educ_Level WHERE id = @education_level_id
    ) THEN 1 ELSE 0 END AS education_level_exists,
    (
        SELECT COUNT(*)
        FROM
        (
            SELECT DISTINCT CONVERT(INT, item.node.value('(@value)[1]', 'NVARCHAR(20)')) AS id
            FROM @bell_schema_ids.nodes('/ids/id') AS item(node)
        ) AS requested
        LEFT JOIN dbo.BellSchema AS schemaRow ON schemaRow.id = requested.id
        WHERE schemaRow.id IS NULL
    ) AS missing_bell_schema_count;

