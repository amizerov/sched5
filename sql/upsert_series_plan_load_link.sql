SET NOCOUNT ON;

DECLARE @conflicting_series_id int;

SELECT TOP (1)
    @conflicting_series_id = link.series_id
FROM msu_sched.dbo.x_Series_PlanLoad AS link WITH (UPDLOCK, HOLDLOCK)
INNER JOIN msu_sched.dbo.Series AS seriesRow WITH (UPDLOCK, HOLDLOCK)
    ON seriesRow.id = link.series_id
WHERE seriesRow.timetable_id = @timetable_id
  AND link.series_id <> @series_id
  AND link.nfirm = @nfirm
  AND link.educ_plan_id = @educ_plan_id
  AND link.sub_plan_id = @sub_plan_id
  AND link.comp_term_id = @comp_term_id
  AND link.subject_id = @subject_id
  AND link.class_type_id = @class_type_id
  AND link.year_enter = @year_enter
  AND link.num_term = @num_term
  AND
  (
      link.audience_id = @audience_id
      OR (link.audience_id IS NULL AND @audience_id IS NULL)
      OR
      (
          @audience_id IS NOT NULL
          AND EXISTS
          (
              SELECT 1
              FROM msu_sched.dbo.x_Series_Audience AS seriesAudience
              WHERE seriesAudience.series_id = link.series_id
                AND seriesAudience.audience_id = @audience_id
          )
      )
  )
ORDER BY link.series_id;

IF @conflicting_series_id IS NOT NULL
BEGIN
    DECLARE @conflict_message nvarchar(2048) =
        N'Плановая нагрузка для выбранного состава уже занята серией ID '
        + CONVERT(nvarchar(20), @conflicting_series_id)
        + N'. Вернитесь в рабочий план и откройте существующую серию.';
    THROW 51061, @conflict_message, 1;
END;

IF NOT EXISTS
(
    SELECT 1
    FROM msu_sched.dbo.x_Series_PlanLoad WITH (UPDLOCK, HOLDLOCK)
    WHERE series_id = @series_id
      AND nfirm = @nfirm
      AND comp_term_id = @comp_term_id
      AND class_type_id = @class_type_id
)
BEGIN
    INSERT INTO msu_sched.dbo.x_Series_PlanLoad
    (
        series_id, nfirm, educ_plan_id, sub_plan_id, comp_term_id, subject_id,
        class_type_id, year_enter, num_term, hours_per_week, weeks_count, audience_id
    )
    VALUES
    (
        @series_id, @nfirm, @educ_plan_id, @sub_plan_id, @comp_term_id, @subject_id,
        @class_type_id, @year_enter, @num_term, @hours_per_week, @weeks_count, @audience_id
    );
END;
