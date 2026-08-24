DECLARE @faculty_id int = 5;
DECLARE @timetable_id int = 2204;
DECLARE @series_id int = 1201;
DECLARE @expected_series_row_version binary(8) = 0x0000000000000001;
DECLARE @day_of_week tinyint = 0;
DECLARE @slot_index tinyint = 0;
DECLARE @para_num int = 1;
DECLARE @start_time nvarchar(5) = N'08:30';
DECLARE @end_time nvarchar(5) = N'10:00';
DECLARE @room_id int = NULL;
DECLARE @room_name nvarchar(200) = NULL;
DECLARE @bell_schema_id int = 1;
DECLARE @start_week int = 1;
DECLARE @end_week int = 18;
DECLARE @skip_weeks tinyint = 0;
DECLARE @class_type_id int = 1;
DECLARE @main_prepod_id int = 10;
DECLARE @occurrences_xml nvarchar(max) =
    N'<occurrences><occurrence rowNumber="0" occurrenceNo="1" startDt="2025-09-01T08:30:00" endDt="2025-09-01T10:00:00" /></occurrences>';
DECLARE @teacher_ids_xml nvarchar(max) = N'<ids><teacher id="10" /></ids>';
DECLARE @audience_ids_xml nvarchar(max) = N'<ids><audience id="146" /></ids>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF NOT EXISTS
(
    SELECT 1
    FROM dbo.Series AS series WITH (UPDLOCK, HOLDLOCK)
    INNER JOIN dbo.Timetable AS timetable
        ON timetable.id = series.timetable_id
       AND timetable.id = @timetable_id
       AND timetable.is_working = 1
    INNER JOIN dbo.Facultet AS faculty
        ON faculty.id = timetable.facultet_id
       AND faculty.NFirm = @faculty_id
    WHERE series.id = @series_id
      AND series.row_version = @expected_series_row_version
)
    THROW 51051, N'Серия уже изменена. Обновите шахматку перед размещением.', 1;

IF EXISTS
(
    SELECT 1
    FROM dbo.SeriesSlot AS slot WITH (UPDLOCK, HOLDLOCK)
    WHERE slot.series_id = @series_id
      AND ISNULL(slot.is_active, 1) = 1
)
OR EXISTS
(
    SELECT 1
    FROM dbo.Schedule AS schedule WITH (UPDLOCK, HOLDLOCK)
    WHERE schedule.series_id = @series_id
      AND ISNULL(schedule.is_cancelled, 0) = 0
)
    THROW 51052, N'Серия уже размещена. Обновите шахматку.', 1;

DECLARE @para_num_id int;
SELECT TOP (1) @para_num_id = id
FROM dbo.ParaNum
WHERE [Number] = @para_num;

IF @para_num_id IS NULL
    THROW 51053, N'Для выбранной пары не найдена запись ParaNum.', 1;

DECLARE @occurrences_document xml = CONVERT(xml, @occurrences_xml);
DECLARE @teacher_document xml = CONVERT(xml, @teacher_ids_xml);
DECLARE @audience_document xml = CONVERT(xml, @audience_ids_xml);

DECLARE @Occurrences table
(
    row_number int NOT NULL PRIMARY KEY,
    occurrence_no int NOT NULL,
    start_dt datetime2(0) NOT NULL,
    end_dt datetime2(0) NOT NULL
);

INSERT INTO @Occurrences (row_number, occurrence_no, start_dt, end_dt)
SELECT
    CONVERT(int, occurrence.node.value('(@rowNumber)[1]', 'nvarchar(20)')),
    CONVERT(int, occurrence.node.value('(@occurrenceNo)[1]', 'nvarchar(20)')),
    CONVERT(datetime2(0), occurrence.node.value('(@startDt)[1]', 'nvarchar(30)'), 126),
    CONVERT(datetime2(0), occurrence.node.value('(@endDt)[1]', 'nvarchar(30)'), 126)
FROM @occurrences_document.nodes('/occurrences/occurrence') AS occurrence(node);

IF NOT EXISTS (SELECT 1 FROM @Occurrences)
    THROW 51054, N'Шаблон серии не создаёт ни одного занятия.', 1;

IF EXISTS
(
    SELECT 1
    FROM @Occurrences
    WHERE end_dt <= start_dt
)
    THROW 51055, N'В шаблоне серии найден некорректный интервал занятия.', 1;

DECLARE @slot table (series_slot_id int NOT NULL);

INSERT INTO dbo.SeriesSlot
(
    series_id,
    day_of_week,
    slot_index,
    paraNum_id,
    para_num,
    start_time,
    end_time,
    room_id,
    room_name,
    bellSchema_id,
    start_week,
    end_week,
    skip_weeks,
    is_active,
    created_at,
    updated_at
)
OUTPUT INSERTED.id INTO @slot (series_slot_id)
VALUES
(
    @series_id,
    @day_of_week,
    @slot_index,
    @para_num_id,
    @para_num,
    CONVERT(time(0), @start_time),
    CONVERT(time(0), @end_time),
    @room_id,
    @room_name,
    @bell_schema_id,
    @start_week,
    @end_week,
    @skip_weeks,
    1,
    SYSUTCDATETIME(),
    SYSUTCDATETIME()
);

DECLARE @series_slot_id int = (SELECT TOP (1) series_slot_id FROM @slot);

IF COL_LENGTH(N'dbo.SeriesSlot', N'placement_mode') IS NOT NULL
BEGIN
    EXEC sp_executesql
        N'UPDATE dbo.SeriesSlot SET placement_mode = ''pair'' WHERE id = @series_slot_id',
        N'@series_slot_id int',
        @series_slot_id = @series_slot_id;
END;

IF COL_LENGTH(N'dbo.SeriesSlot', N'time_override') IS NOT NULL
BEGIN
    EXEC sp_executesql
        N'UPDATE dbo.SeriesSlot SET time_override = 0 WHERE id = @series_slot_id',
        N'@series_slot_id int',
        @series_slot_id = @series_slot_id;
END;

DECLARE @Inserted table
(
    row_number int NOT NULL PRIMARY KEY,
    schedule_id int NOT NULL UNIQUE
);

MERGE dbo.Schedule WITH (HOLDLOCK) AS target
USING @Occurrences AS source
    ON 1 = 0
WHEN NOT MATCHED THEN
    INSERT
    (
        series_id,
        prepod_id,
        classType_id,
        room_id,
        room_name,
        paraNum,
        startDt,
        endDt,
        is_manual_override,
        manual_override_mask,
        manual_override_at,
        series_slot_id,
        occurrence_no,
        is_cancelled,
        lock_mask,
        updated_at
    )
    VALUES
    (
        @series_id,
        @main_prepod_id,
        @class_type_id,
        @room_id,
        @room_name,
        @para_num,
        source.start_dt,
        source.end_dt,
        0,
        0,
        NULL,
        @series_slot_id,
        source.occurrence_no,
        0,
        0,
        SYSUTCDATETIME()
    )
OUTPUT source.row_number, INSERTED.id
INTO @Inserted (row_number, schedule_id);

IF OBJECT_ID(N'dbo.x_Schedule_Prepod', N'U') IS NOT NULL
BEGIN
    INSERT INTO dbo.x_Schedule_Prepod (schedule_id, prepod_id)
    SELECT DISTINCT
        inserted.schedule_id,
        CONVERT(int, teacher.node.value('(@id)[1]', 'nvarchar(20)'))
    FROM @Inserted AS inserted
    CROSS APPLY @teacher_document.nodes('/ids/teacher') AS teacher(node)
    WHERE CONVERT(int, teacher.node.value('(@id)[1]', 'nvarchar(20)')) > 0;
END;

INSERT INTO dbo.x_Schedule_Audience
(
    schedule_id,
    audience_id,
    role_type,
    is_inherited,
    updated_at
)
SELECT DISTINCT
    inserted.schedule_id,
    CONVERT(int, audience.node.value('(@id)[1]', 'nvarchar(20)')),
    N'participant',
    1,
    SYSUTCDATETIME()
FROM @Inserted AS inserted
CROSS APPLY @audience_document.nodes('/ids/audience') AS audience(node)
WHERE CONVERT(int, audience.node.value('(@id)[1]', 'nvarchar(20)')) > 0;

SELECT
    @series_slot_id AS series_slot_id,
    COUNT(*) AS created_schedule_count
FROM @Inserted;
