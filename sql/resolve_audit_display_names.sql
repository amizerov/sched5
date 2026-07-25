USE [msu_sched];
GO

DECLARE @prepod_ids_xml nvarchar(max) = N'<ids />';
DECLARE @audience_ids_xml nvarchar(max) = N'<ids />';
DECLARE @subject_ids_xml nvarchar(max) = N'<ids />';
DECLARE @class_type_ids_xml nvarchar(max) = N'<ids />';
DECLARE @room_ids_xml nvarchar(max) = N'<ids />';

-- APP_QUERY_START
DECLARE @prepod_xml xml = TRY_CONVERT(xml, @prepod_ids_xml);
DECLARE @audience_xml xml = TRY_CONVERT(xml, @audience_ids_xml);
DECLARE @subject_xml xml = TRY_CONVERT(xml, @subject_ids_xml);
DECLARE @class_type_xml xml = TRY_CONVERT(xml, @class_type_ids_xml);
DECLARE @room_xml xml = TRY_CONVERT(xml, @room_ids_xml);

IF @prepod_xml IS NULL SET @prepod_xml = N'<ids />';
IF @audience_xml IS NULL SET @audience_xml = N'<ids />';
IF @subject_xml IS NULL SET @subject_xml = N'<ids />';
IF @class_type_xml IS NULL SET @class_type_xml = N'<ids />';
IF @room_xml IS NULL SET @room_xml = N'<ids />';

;WITH RequestedPrepod AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM @prepod_xml.nodes('/ids/id') AS item(node)
),
RequestedAudience AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM @audience_xml.nodes('/ids/id') AS item(node)
),
RequestedSubject AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM @subject_xml.nodes('/ids/id') AS item(node)
),
RequestedClassType AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM @class_type_xml.nodes('/ids/id') AS item(node)
),
RequestedRoom AS (
    SELECT DISTINCT CONVERT(int, item.node.value('(@v)[1]', 'nvarchar(20)')) AS id
    FROM @room_xml.nodes('/ids/id') AS item(node)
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
