SELECT
    t.name AS table_name,
    c.column_id,
    c.name AS column_name,
    ty.name AS type_name,
    c.max_length,
    c.is_nullable
FROM sys.tables AS t
INNER JOIN sys.columns AS c
    ON c.object_id = t.object_id
INNER JOIN sys.types AS ty
    ON ty.user_type_id = c.user_type_id
WHERE t.name IN (N'Room', N'RoomCapacity', N'Room_Capacity', N'Capacity', N'Audience', N'AudienceMember', N'AudiencePart', N'AudienceSource', N'Timetable')
   OR t.name LIKE N'%Capacity%'
ORDER BY t.name, c.column_id;
