SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.RoomOccupancyRoomBinding', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.RoomOccupancyRoomBinding (
        id BIGINT IDENTITY(1, 1) NOT NULL
            CONSTRAINT PK_RoomOccupancyRoomBinding PRIMARY KEY,
        source_room_text NVARCHAR(150) NOT NULL,
        source_room_key NVARCHAR(150) NOT NULL,
        room_id INT NOT NULL,
        is_active BIT NOT NULL
            CONSTRAINT DF_RoomOccupancyRoomBinding_is_active DEFAULT (1),
        created_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_RoomOccupancyRoomBinding_created_at DEFAULT (SYSDATETIME()),
        created_by_app_user_id INT NULL,
        updated_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_RoomOccupancyRoomBinding_updated_at DEFAULT (SYSDATETIME()),
        updated_by_app_user_id INT NULL
    );

    CREATE UNIQUE INDEX UX_RoomOccupancyRoomBinding_source_room_key
        ON dbo.RoomOccupancyRoomBinding(source_room_key);
END;

SELECT
    id,
    source_room_text,
    source_room_key,
    room_id,
    is_active,
    created_at,
    created_by_app_user_id,
    updated_at,
    updated_by_app_user_id
FROM dbo.RoomOccupancyRoomBinding
ORDER BY source_room_text, id;
