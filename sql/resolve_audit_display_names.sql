USE [msu_sched];
GO

DECLARE @prepod_ids_json nvarchar(max) = N'[]';
DECLARE @audience_ids_json nvarchar(max) = N'[]';
DECLARE @subject_ids_json nvarchar(max) = N'[]';
DECLARE @class_type_ids_json nvarchar(max) = N'[]';
DECLARE @room_ids_json nvarchar(max) = N'[]';

-- APP_QUERY_START
SELECT N'prepod' AS entity_kind, prepod.id, prepod.[Name] AS display_name
FROM msu_sched.dbo.Prepod AS prepod
INNER JOIN OPENJSON(@prepod_ids_json) WITH (id int '$') AS requested
  ON requested.id = prepod.id

UNION ALL

SELECT N'audience', audience.id, audience.[Name]
FROM msu_sched.dbo.Audience AS audience
INNER JOIN OPENJSON(@audience_ids_json) WITH (id int '$') AS requested
  ON requested.id = audience.id

UNION ALL

SELECT N'subject', subject.id, subject.[Name]
FROM msu_sched.dbo.Subject AS subject
INNER JOIN OPENJSON(@subject_ids_json) WITH (id int '$') AS requested
  ON requested.id = subject.id

UNION ALL

SELECT N'class_type', class_type.id, class_type.[Name]
FROM msu_sched.dbo.ClassType AS class_type
INNER JOIN OPENJSON(@class_type_ids_json) WITH (id int '$') AS requested
  ON requested.id = class_type.id

UNION ALL

SELECT N'room', room.id, room.[Name]
FROM msu_sched.dbo.Room AS room
INNER JOIN OPENJSON(@room_ids_json) WITH (id int '$') AS requested
  ON requested.id = room.id;
