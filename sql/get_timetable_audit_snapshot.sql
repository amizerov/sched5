USE [msu_sched];
GO

DECLARE @entity_id int = 1;

-- APP_QUERY_START
SELECT
  (
    SELECT
      t.id,
      t.name,
      CONVERT(nvarchar(max), t.description) AS description,
      t.educplan_id,
      t.facultet_id,
      t.academic_year,
      t.period_type,
      t.period_name,
      t.start_date,
      t.end_date,
      t.status,
      t.is_working,
      t.working_selected_at,
      t.created_at,
      t.updated_at,
      CONVERT(varchar(18), t.row_version, 1) AS row_version
    FROM msu_sched.dbo.Timetable AS t
    WHERE t.id = @entity_id
    FOR JSON PATH, WITHOUT_ARRAY_WRAPPER, INCLUDE_NULL_VALUES
  ) AS snapshot_json;
