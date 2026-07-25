USE [msu_sched];
GO

DECLARE @prepod_ids_xml nvarchar(max) = N'<ids />';
DECLARE @audience_ids_xml nvarchar(max) = N'<ids />';
DECLARE @subject_ids_xml nvarchar(max) = N'<ids />';
DECLARE @class_type_ids_xml nvarchar(max) = N'<ids />';
DECLARE @room_ids_xml nvarchar(max) = N'<ids />';

-- APP_QUERY_START
;WITH RequestedPrepod AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM (
        SELECT CONVERT(xml, ISNULL(@prepod_ids_xml, N'<ids />')) AS document_xml
    ) AS source
    CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
),
RequestedAudience AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM (
        SELECT CONVERT(xml, ISNULL(@audience_ids_xml, N'<ids />')) AS document_xml
    ) AS source
    CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
),
RequestedSubject AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM (
        SELECT CONVERT(xml, ISNULL(@subject_ids_xml, N'<ids />')) AS document_xml
    ) AS source
    CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
),
RequestedClassType AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM (
        SELECT CONVERT(xml, ISNULL(@class_type_ids_xml, N'<ids />')) AS document_xml
    ) AS source
    CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
),
RequestedRoom AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM (
        SELECT CONVERT(xml, ISNULL(@room_ids_xml, N'<ids />')) AS document_xml
    ) AS source
    CROSS APPLY source.document_xml.nodes('/ids/id') AS item(node)
)
SELECT N'prepod' AS entity_kind, prepod.id, prepod.[Name] AS display_name
FROM msu_sched.dbo.Prepod AS prepod
INNER JOIN RequestedPrepod AS requested
  ON requested.id = prepod.id

UNION ALL

SELECT N'audience', audience.id, audience.[Name]
FROM msu_sched.dbo.Audience AS audience
INNER JOIN RequestedAudience AS requested
  ON requested.id = audience.id

UNION ALL

SELECT N'subject', subject.id, subject.[Name]
FROM msu_sched.dbo.Subject AS subject
INNER JOIN RequestedSubject AS requested
  ON requested.id = subject.id

UNION ALL

SELECT N'class_type', class_type.id, class_type.[Name]
FROM msu_sched.dbo.ClassType AS class_type
INNER JOIN RequestedClassType AS requested
  ON requested.id = class_type.id

UNION ALL

SELECT N'room', room.id, room.[Name]
FROM msu_sched.dbo.Room AS room
INNER JOIN RequestedRoom AS requested
  ON requested.id = room.id;
