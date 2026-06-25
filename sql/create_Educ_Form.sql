USE [msu_sched]
GO

IF OBJECT_ID(N'dbo.Educ_Form', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Educ_Form
    (
        id INT NOT NULL CONSTRAINT PK_Educ_Form PRIMARY KEY,
        [name] NVARCHAR(100) NOT NULL,
        short_name NVARCHAR(30) NOT NULL,
        name_en NVARCHAR(100) NULL,
        name_genitive NVARCHAR(100) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_Educ_Form_created_at DEFAULT SYSUTCDATETIME(),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_Educ_Form_updated_at DEFAULT SYSUTCDATETIME()
    );
END
GO

IF COL_LENGTH(N'dbo.Educ_Form', N'name_en') IS NULL
    ALTER TABLE dbo.Educ_Form ADD name_en NVARCHAR(100) NULL;
GO

IF COL_LENGTH(N'dbo.Educ_Form', N'name_genitive') IS NULL
    ALTER TABLE dbo.Educ_Form ADD name_genitive NVARCHAR(100) NULL;
GO

MERGE dbo.Educ_Form AS target
USING
(
    VALUES
        (1, N'очная',                    N'очн',   N'Full-time',             N'очного'),
        (2, N'очно-заочная (вечерняя)',  N'веч',   N'Part-time (evening)',   N'очно-заочного'),
        (3, N'заочная',                  N'заоч.', N'Correspondence',        N'заочного')
) AS source (id, [name], short_name, name_en, name_genitive)
ON target.id = source.id
WHEN MATCHED THEN
    UPDATE SET
        [name] = source.[name],
        short_name = source.short_name,
        name_en = source.name_en,
        name_genitive = source.name_genitive,
        updated_at = SYSUTCDATETIME()
WHEN NOT MATCHED THEN
    INSERT (id, [name], short_name, name_en, name_genitive)
    VALUES (source.id, source.[name], source.short_name, source.name_en, source.name_genitive);
GO
