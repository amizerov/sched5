USE [msu_sched];
GO

DECLARE @bell_schema_id INT = NULL;
DECLARE @facultet_id INT = 1;
DECLARE @name NVARCHAR(255) = N'Вечерняя схема';
DECLARE @description NVARCHAR(MAX) = NULL;
DECLARE @slots_xml NVARCHAR(MAX) = N'<slots><slot paraNumId="1" start="09:00" end="10:30" /></slots>';

-- APP_QUERY_BEGIN
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @slots XML = CONVERT(XML, @slots_xml);
DECLARE @saved_id INT = @bell_schema_id;

BEGIN TRANSACTION;

IF @saved_id IS NULL
BEGIN
    INSERT INTO dbo.BellSchema ([Name], [Description], building_id, facultet_id)
    VALUES (@name, @description, NULL, @facultet_id);
    SET @saved_id = CONVERT(INT, SCOPE_IDENTITY());
END
ELSE
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.BellSchema WITH (UPDLOCK, HOLDLOCK) WHERE id = @saved_id)
        THROW 51070, N'Схема звонков не найдена.', 1;

    UPDATE dbo.BellSchema
    SET [Name] = @name,
        [Description] = @description,
        facultet_id = @facultet_id
    WHERE id = @saved_id;

    DELETE FROM dbo.x_BellSchema_ParaNum
    WHERE bellSchema_id = @saved_id;
END;

INSERT INTO dbo.x_BellSchema_ParaNum (paraNum_id, bellSchema_id, startTime, endTime)
SELECT
    slot_node.value('@paraNumId', 'int'),
    @saved_id,
    CONVERT(DATETIME, N'1900-01-01T' + slot_node.value('@start', 'nvarchar(5)') + N':00', 126),
    CONVERT(DATETIME, N'1900-01-01T' + slot_node.value('@end', 'nvarchar(5)') + N':00', 126)
FROM @slots.nodes('/slots/slot') AS source(slot_node)
JOIN dbo.ParaNum AS pn ON pn.id = slot_node.value('@paraNumId', 'int');

IF @@ROWCOUNT <> @slots.value('count(/slots/slot)', 'int')
    THROW 51071, N'Одна или несколько пар не найдены в справочнике ParaNum.', 1;

COMMIT TRANSACTION;

SELECT @saved_id AS id;
