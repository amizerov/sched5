/*
  Manual idempotent migration. Do not execute from the application.
  Declares which visual bell guides are available in a timetable.
*/
USE [msu_sched];
GO

IF OBJECT_ID(N'dbo.TimetableBellSchema', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.TimetableBellSchema
    (
        timetable_id INT NOT NULL,
        bell_schema_id INT NOT NULL,
        is_default BIT NOT NULL CONSTRAINT DF_TimetableBellSchema_is_default DEFAULT (0),
        sort_order INT NOT NULL CONSTRAINT DF_TimetableBellSchema_sort_order DEFAULT (0),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_TimetableBellSchema_created_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_TimetableBellSchema PRIMARY KEY (timetable_id, bell_schema_id),
        CONSTRAINT FK_TimetableBellSchema_Timetable FOREIGN KEY (timetable_id)
            REFERENCES dbo.Timetable(id),
        CONSTRAINT FK_TimetableBellSchema_BellSchema FOREIGN KEY (bell_schema_id)
            REFERENCES dbo.BellSchema(id),
        CONSTRAINT CK_TimetableBellSchema_sort_order CHECK (sort_order >= 0)
    );

    CREATE UNIQUE INDEX UX_TimetableBellSchema_default
        ON dbo.TimetableBellSchema(timetable_id)
        WHERE is_default = 1;
END;
GO

