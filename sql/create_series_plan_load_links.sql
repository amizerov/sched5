SET NOCOUNT ON;

IF OBJECT_ID(N'dbo.x_Series_PlanLoad', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.x_Series_PlanLoad
    (
        id INT IDENTITY(1, 1) NOT NULL,
        series_id INT NOT NULL,
        nfirm INT NOT NULL,
        educ_plan_id INT NOT NULL,
        sub_plan_id INT NOT NULL,
        comp_term_id INT NOT NULL,
        subject_id INT NOT NULL,
        class_type_id INT NOT NULL,
        year_enter INT NOT NULL,
        num_term INT NOT NULL,
        hours_per_week DECIMAL(8, 2) NOT NULL,
        weeks_count INT NOT NULL,
        audience_id INT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_x_Series_PlanLoad_created_at DEFAULT (SYSUTCDATETIME()),
        updated_at DATETIME2(0) NOT NULL CONSTRAINT DF_x_Series_PlanLoad_updated_at DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT PK_x_Series_PlanLoad PRIMARY KEY CLUSTERED (id),
        CONSTRAINT FK_x_Series_PlanLoad_Series FOREIGN KEY (series_id)
            REFERENCES dbo.Series(id) ON DELETE CASCADE,
        CONSTRAINT FK_x_Series_PlanLoad_Audience FOREIGN KEY (audience_id)
            REFERENCES dbo.Audience(id),
        CONSTRAINT UQ_x_Series_PlanLoad UNIQUE (series_id, nfirm, comp_term_id, class_type_id),
        CONSTRAINT CK_x_Series_PlanLoad_hours CHECK (hours_per_week > 0),
        CONSTRAINT CK_x_Series_PlanLoad_weeks CHECK (weeks_count > 0)
    );
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Series_PlanLoad')
      AND name = N'IX_x_Series_PlanLoad_comp_term'
)
BEGIN
    CREATE INDEX IX_x_Series_PlanLoad_comp_term
        ON dbo.x_Series_PlanLoad (nfirm, comp_term_id, class_type_id)
        INCLUDE (series_id, audience_id, subject_id, hours_per_week, weeks_count);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Series_PlanLoad')
      AND name = N'IX_x_Series_PlanLoad_series'
)
BEGIN
    CREATE INDEX IX_x_Series_PlanLoad_series
        ON dbo.x_Series_PlanLoad (series_id)
        INCLUDE (comp_term_id, sub_plan_id, audience_id);
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.x_Series_PlanLoad')
      AND name = N'IX_x_Series_PlanLoad_context'
)
BEGIN
    CREATE INDEX IX_x_Series_PlanLoad_context
        ON dbo.x_Series_PlanLoad (educ_plan_id, year_enter, num_term, subject_id, class_type_id)
        INCLUDE (series_id, sub_plan_id, hours_per_week, weeks_count, audience_id);
END;

/*
  Безопасный backfill существующих серий. Вставляется только однозначно найденная
  компонента того же плана, подплана, предмета, типа занятия и периода действия.
  Comp_Term находится в основной БД NewStud, поэтому этот блок выполняется из неё.
*/
