SET NOCOUNT ON;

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
