USE [msu_sched];
GO

IF COL_LENGTH(N'dbo.Series', N'room_id') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD room_id INT NULL;
END;
GO

IF COL_LENGTH(N'dbo.Series', N'room_name') IS NULL
BEGIN
    ALTER TABLE dbo.Series ADD room_name NVARCHAR(200) NULL;
END;
GO

IF OBJECT_ID(N'dbo.Room', N'U') IS NOT NULL
   AND OBJECT_ID(N'dbo.FK_Series_Room', N'F') IS NULL
BEGIN
    ALTER TABLE dbo.Series WITH CHECK
    ADD CONSTRAINT FK_Series_Room
        FOREIGN KEY (room_id) REFERENCES dbo.Room(id);
END;
GO

-- Проверка после применения:
SELECT
    series.id AS series_id,
    series.room_id,
    series.room_name,
    room.[Number] AS room_number
FROM dbo.Series AS series
LEFT JOIN dbo.Room AS room
    ON room.id = series.room_id
WHERE series.room_id IS NOT NULL
ORDER BY series.id;
