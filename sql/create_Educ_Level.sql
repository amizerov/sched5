USE [msu_sched]
GO

IF OBJECT_ID(N'dbo.Educ_Level', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Educ_Level
    (
        id INT NOT NULL CONSTRAINT PK_Educ_Level PRIMARY KEY,
        [name] NVARCHAR(100) NOT NULL,
        short_name NVARCHAR(30) NOT NULL,
        name_en NVARCHAR(100) NULL,
        name_genitive NVARCHAR(100) NULL,
        learners_name NVARCHAR(100) NULL,
        code_1c INT NOT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_Educ_Level_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_Educ_Level_updated_at DEFAULT SYSUTCDATETIME()
    );
END
GO

IF COL_LENGTH(N'dbo.Educ_Level', N'name_en') IS NULL
    ALTER TABLE dbo.Educ_Level ADD name_en NVARCHAR(100) NULL;
GO

IF COL_LENGTH(N'dbo.Educ_Level', N'name_genitive') IS NULL
    ALTER TABLE dbo.Educ_Level ADD name_genitive NVARCHAR(100) NULL;
GO

IF COL_LENGTH(N'dbo.Educ_Level', N'learners_name') IS NULL
    ALTER TABLE dbo.Educ_Level ADD learners_name NVARCHAR(100) NULL;
GO

IF COL_LENGTH(N'dbo.Educ_Level', N'code_1c') IS NULL
    ALTER TABLE dbo.Educ_Level ADD code_1c INT NULL;
GO

MERGE dbo.Educ_Level AS target
USING
(
    VALUES
        (1, N'специалитет',  N'спец', N'Specialist',        N'специалитета',  N'специалисты',  1),
        (2, N'бакалавриат',  N'бак',  N'Bachelor degree',   N'бакалавриата',  N'бакалавры',    2),
        (3, N'магистратура', N'маг',  N'Master degree',     N'магистратуры',  N'магистры',     3)
) AS source (id, [name], short_name, name_en, name_genitive, learners_name, code_1c)
ON target.id = source.id
WHEN MATCHED THEN
    UPDATE SET
        [name] = source.[name],
        short_name = source.short_name,
        name_en = source.name_en,
        name_genitive = source.name_genitive,
        learners_name = source.learners_name,
        code_1c = source.code_1c,
        updated_at = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
    INSERT (id, [name], short_name, name_en, name_genitive, learners_name, code_1c)
    VALUES (source.id, source.[name], source.short_name, source.name_en, source.name_genitive, source.learners_name, source.code_1c);
GO

IF EXISTS (
    SELECT 1
    FROM sys.columns c
    WHERE c.object_id = OBJECT_ID(N'dbo.Educ_Level')
      AND c.name = N'code_1c'
      AND c.is_nullable = 1
)
BEGIN
    ALTER TABLE dbo.Educ_Level ALTER COLUMN code_1c INT NOT NULL;
END
GO
