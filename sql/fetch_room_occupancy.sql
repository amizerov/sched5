SET NOCOUNT ON;

DECLARE @effective_load_pool_id BIGINT;

IF @requested_load_pool_id IS NOT NULL
BEGIN
    SELECT @effective_load_pool_id = pool.id
    FROM dbo.LoadPools AS pool
    WHERE pool.id = @requested_load_pool_id;

    IF @effective_load_pool_id IS NULL
    BEGIN
        RAISERROR(N'Выбранный пул загрузки не найден.', 16, 1);
        RETURN;
    END;
END;

IF @effective_load_pool_id IS NULL
BEGIN
    SELECT TOP (1) @effective_load_pool_id = pool.id
    FROM dbo.LoadPools AS pool
    WHERE CONVERT(DATE, GETDATE()) BETWEEN pool.date_from AND pool.date_to
    ORDER BY CASE WHEN pool.status = 1 THEN 0 ELSE 1 END, pool.id DESC;
END;

IF @effective_load_pool_id IS NULL
BEGIN
    SELECT TOP (1) @effective_load_pool_id = pool.id
    FROM dbo.LoadPools AS pool
    ORDER BY CASE WHEN pool.status = 1 THEN 0 ELSE 1 END,
             pool.academic_year DESC, pool.period DESC, pool.id DESC;
END;

SELECT
    pool.id,
    pool.[name],
    pool.academic_year,
    pool.period,
    CONVERT(CHAR(10), pool.date_from, 23) AS date_from,
    CONVERT(CHAR(10), pool.date_to, 23) AS date_to,
    pool.status,
    pool.note
FROM dbo.LoadPools AS pool
ORDER BY pool.academic_year DESC, pool.period DESC, pool.id DESC;

SELECT
    pool.id,
    pool.[name],
    pool.academic_year,
    pool.period,
    CONVERT(CHAR(10), pool.date_from, 23) AS date_from,
    CONVERT(CHAR(10), pool.date_to, 23) AS date_to,
    pool.status,
    pool.note,
    (SELECT COUNT(*) FROM dbo.Loads AS load_item WHERE load_item.load_pool_id = pool.id) AS loads_count
FROM dbo.LoadPools AS pool
WHERE pool.id = @effective_load_pool_id;

SELECT
    schema_item.id,
    schema_item.[Name] AS [name],
    schema_item.[Description] AS [description],
    schema_item.building_id,
    schema_slot.paraNum_id AS para_num_id,
    para.[Number] AS para_number,
    CONVERT(CHAR(5), schema_slot.startTime, 108) AS start_time,
    CONVERT(CHAR(5), schema_slot.endTime, 108) AS end_time
FROM msu_sched.dbo.BellSchema AS schema_item
LEFT JOIN msu_sched.dbo.x_BellSchema_ParaNum AS schema_slot
    ON schema_slot.bellSchema_id = schema_item.id
LEFT JOIN msu_sched.dbo.ParaNum AS para
    ON para.id = schema_slot.paraNum_id
ORDER BY [name], schema_item.id, para_number, start_time;

SELECT
    lesson.id,
    lesson.load_id,
    load_item.faculty_id,
    load_item.kurs AS course,
    load_item.bell_schema_id,
    lesson.day_of_week,
    CONVERT(CHAR(5), lesson.start_time, 108) AS start_time,
    CONVERT(CHAR(5), lesson.end_time, 108) AS end_time,
    lesson.pair_no,
    lesson.room_id,
    NULLIF(LTRIM(RTRIM(lesson.room_text)), N'') AS room_text,
    lesson.room_capacity,
    lesson.building_id,
    lesson.subject_id,
    NULLIF(LTRIM(RTRIM(lesson.subject_text)), N'') AS subject_text,
    lesson.class_type_id,
    NULLIF(LTRIM(RTRIM(lesson.class_type_text)), N'') AS class_type_text,
    lesson.teacher_id,
    NULLIF(LTRIM(RTRIM(lesson.teacher_text)), N'') AS teacher_text,
    NULLIF(LTRIM(RTRIM(lesson.groups_text)), N'') AS groups_text,
    lesson.week_parity,
    lesson.start_week,
    lesson.end_week,
    (
        SELECT SUM(group_item.students_count)
        FROM dbo.LessonGroups AS group_item
        WHERE group_item.lesson_id = lesson.id
    ) AS students_count
FROM dbo.Lessons AS lesson
INNER JOIN dbo.Loads AS load_item
    ON load_item.id = lesson.load_id
INNER JOIN dbo.LoadPools AS selected_pool
    ON selected_pool.id = load_item.load_pool_id
WHERE load_item.load_pool_id = @effective_load_pool_id
  AND load_item.year_start = selected_pool.academic_year
  AND load_item.semester = selected_pool.period
  AND NULLIF(LTRIM(RTRIM(lesson.room_text)), N'') IS NOT NULL
ORDER BY lesson.day_of_week, lesson.start_time, lesson.room_capacity DESC, lesson.room_text, lesson.id;

SELECT
    load_item.id,
    load_item.faculty_id,
    load_item.year_start,
    load_item.semester,
    load_item.kurs AS course,
    load_item.[level],
    load_item.form,
    load_item.bell_schema_id,
    load_item.load_kind
FROM dbo.Loads AS load_item
INNER JOIN dbo.LoadPools AS selected_pool
    ON selected_pool.id = load_item.load_pool_id
WHERE load_item.load_pool_id = @effective_load_pool_id
  AND load_item.year_start = selected_pool.academic_year
  AND load_item.semester = selected_pool.period
ORDER BY load_item.faculty_id, load_item.kurs, load_item.id;

IF OBJECT_ID(N'dbo.RoomOccupancyRoomBinding', N'U') IS NOT NULL
BEGIN
    SELECT
        binding.id,
        binding.source_room_text,
        binding.source_room_key,
        binding.room_id
    FROM dbo.RoomOccupancyRoomBinding AS binding
    WHERE binding.is_active = 1
    ORDER BY binding.source_room_text, binding.id;
END
ELSE
BEGIN
    SELECT
        CAST(NULL AS BIGINT) AS id,
        CAST(NULL AS NVARCHAR(150)) AS source_room_text,
        CAST(NULL AS NVARCHAR(150)) AS source_room_key,
        CAST(NULL AS INT) AS room_id
    WHERE 1 = 0;
END;
