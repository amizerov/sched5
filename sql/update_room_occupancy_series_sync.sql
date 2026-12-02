SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Loads', N'source_series_id') IS NULL
BEGIN
    ALTER TABLE dbo.Loads
        ADD source_series_id INT NULL;
END;

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Loads')
      AND [name] = N'UX_Loads_SourceSeries_Pool'
)
BEGIN
    EXEC sys.sp_executesql N'
        CREATE UNIQUE INDEX UX_Loads_SourceSeries_Pool
            ON dbo.Loads (source_series_id, load_pool_id)
            WHERE source_series_id IS NOT NULL;
    ';
END;

COMMIT TRANSACTION;

SELECT
    COL_LENGTH(N'dbo.Loads', N'source_series_id') AS source_series_id_length,
    INDEXPROPERTY(OBJECT_ID(N'dbo.Loads'), N'UX_Loads_SourceSeries_Pool', N'IndexID') AS index_id;
