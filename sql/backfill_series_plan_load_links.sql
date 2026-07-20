SET NOCOUNT ON;

IF OBJECT_ID(N'msu_sched.dbo.x_Series_PlanLoad', N'U') IS NULL
BEGIN
    RAISERROR(N'Сначала выполните sql/create_series_plan_load_links.sql в базе msu_sched.', 16, 1);
    RETURN;
END;

;WITH CandidateLoads AS
(
    SELECT
        s.id AS series_id,
        ct.NFirm AS nfirm,
        s.educplan_id AS educ_plan_id,
        ct.FK_Sub_Plan AS sub_plan_id,
        ct.PrK_Comp_Term AS comp_term_id,
        sno.FK_Subject_Name AS subject_id,
        s.classType_id AS class_type_id,
        s.educ_year_start - s.kurs + 1 AS year_enter,
        ct.Num_Term AS num_term,
        CAST(s.hoursLoad AS DECIMAL(8, 2)) AS hours_per_week,
        COALESCE(NULLIF(s.weeks_count, 0), NULLIF(ct.Quan_Week, 0)) AS weeks_count,
        primary_audience.audience_id,
        COUNT(*) OVER (PARTITION BY s.id) AS match_count
    FROM msu_sched.dbo.Series AS s
    INNER JOIN dbo.Comp_Term AS ct
        ON ct.FK_Sub_Plan = s.subplan_id
       AND ct.Num_Term = ((s.kurs - 1) * 2 + CASE
            WHEN EXISTS (
                SELECT 1 FROM msu_sched.dbo.Timetable tt
                WHERE tt.id = s.timetable_id
                  AND (LOWER(tt.period_name) LIKE N'%вес%' OR LOWER(tt.period_name) LIKE N'%spring%')
            ) THEN 2 ELSE 1 END)
    INNER JOIN dbo.Subject_Name_Order AS sno
        ON sno.NFirm = ct.NFirm
       AND sno.PrK_Subject_Order = ct.CodOrderID
       AND sno.FK_Plan = s.educplan_id
       AND sno.FK_Subject_Name = s.subject_id
    OUTER APPLY
    (
        SELECT TOP (1) xsa.audience_id
        FROM msu_sched.dbo.x_Series_Audience AS xsa
        INNER JOIN msu_sched.dbo.Audience AS a ON a.id = xsa.audience_id
        WHERE xsa.series_id = s.id
          AND (
              NOT EXISTS (SELECT 1 FROM msu_sched.dbo.AudienceSubplan AS anySubplan WHERE anySubplan.audience_id = a.id)
              OR EXISTS (
                  SELECT 1 FROM msu_sched.dbo.AudienceSubplan AS subplanLink
                  WHERE subplanLink.audience_id = a.id
                    AND subplanLink.subplan_id = s.subplan_id
              )
          )
        ORDER BY CASE WHEN xsa.role_type = N'primary' THEN 0 ELSE 1 END, xsa.id
    ) AS primary_audience
    WHERE s.educplan_id IS NOT NULL
      AND s.subplan_id IS NOT NULL
      AND s.kurs IS NOT NULL
      AND s.educ_year_start IS NOT NULL
      AND s.classType_id BETWEEN 1 AND 4
      AND s.hoursLoad > 0
      AND COALESCE(NULLIF(s.weeks_count, 0), NULLIF(ct.Quan_Week, 0)) > 0
      AND ct.Beg_Act <= s.educ_year_start - s.kurs + 1
      AND (ct.End_Act = 0 OR ct.End_Act >= s.educ_year_start - s.kurs + 1)
      AND CASE s.classType_id
            WHEN 1 THEN ct.Lect_Load
            WHEN 2 THEN ct.Sem_Load
            WHEN 3 THEN ct.Lab_Load
            WHEN 4 THEN ct.Pract_Load
          END = s.hoursLoad
)
INSERT INTO msu_sched.dbo.x_Series_PlanLoad
(
    series_id, nfirm, educ_plan_id, sub_plan_id, comp_term_id, subject_id,
    class_type_id, year_enter, num_term, hours_per_week, weeks_count, audience_id
)
SELECT
    c.series_id, c.nfirm, c.educ_plan_id, c.sub_plan_id, c.comp_term_id, c.subject_id,
    c.class_type_id, c.year_enter, c.num_term, c.hours_per_week, c.weeks_count, c.audience_id
FROM CandidateLoads AS c
WHERE c.match_count = 1
  AND NOT EXISTS
  (
      SELECT 1
      FROM msu_sched.dbo.x_Series_PlanLoad AS existing
      WHERE existing.series_id = c.series_id
        AND existing.nfirm = c.nfirm
        AND existing.comp_term_id = c.comp_term_id
        AND existing.class_type_id = c.class_type_id
  );
