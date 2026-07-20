SET NOCOUNT ON;

SELECT
    DB_NAME() AS database_name,
    CAST(SERVERPROPERTY('ProductVersion') AS NVARCHAR(128)) AS product_version,
    CAST(DATABASEPROPERTYEX(DB_NAME(), 'CompatibilityLevel') AS INT) AS compatibility_level;

SELECT
    TABLE_NAME AS table_name,
    ORDINAL_POSITION AS column_id,
    COLUMN_NAME AS column_name,
    DATA_TYPE AS type_name,
    CHARACTER_MAXIMUM_LENGTH AS max_length,
    IS_NULLABLE AS is_nullable
FROM msu_sched.INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_NAME IN
(
    N'Series', N'x_Series_PlanLoad', N'x_Series_Audience',
    N'Audience', N'AudienceMember', N'AudiencePart', N'PlanLoadPrepod'
)
ORDER BY TABLE_NAME, ORDINAL_POSITION;

SELECT id, [Name]
FROM msu_sched.dbo.ClassType
ORDER BY id;

SELECT
    id,
    [Name],
    facultet_id,
    educplan_id,
    academic_year,
    period_type,
    period_name
FROM msu_sched.dbo.Timetable
WHERE id = @timetable_id;

SELECT
    sp.PrK_Sub_Plan AS sub_plan_id,
    sp.Sub_Plan_Num AS sub_plan_num,
    sp.Sub_Plan_Name AS sub_plan_name,
    COUNT(DISTINCT ct.PrK_Comp_Term) AS component_count
FROM newstud.dbo.Sub_Plan AS sp
LEFT JOIN newstud.dbo.Comp_Term AS ct
    ON ct.NFirm = sp.NFirm
   AND ct.FK_Sub_Plan = sp.PrK_Sub_Plan
   AND ct.Num_Term = @num_term
   AND ct.Beg_Act <= @year_enter
   AND (ct.End_Act = 0 OR ct.End_Act >= @year_enter)
WHERE sp.NFirm = @nfirm
  AND sp.FK_Plan = @educ_plan_id
GROUP BY sp.PrK_Sub_Plan, sp.Sub_Plan_Num, sp.Sub_Plan_Name
ORDER BY sp.Sub_Plan_Num, sp.Sub_Plan_Name;

SELECT
    ct.PrK_Comp_Term AS comp_term_id,
    ct.CodOrderID AS cod_order_id,
    ct.FK_Sub_Plan AS sub_plan_id,
    sp.Sub_Plan_Num AS sub_plan_num,
    sp.Sub_Plan_Name AS sub_plan_name,
    sno.FK_Subject_Name AS subject_id,
    sn.Full_Subject_Name AS subject_name,
    ct.Num_Term AS num_term,
    ct.Quan_Week AS weeks_count,
    ct.Lect_Load,
    ct.Sem_Load,
    ct.Lab_Load,
    ct.Pract_Load,
    ct.Substitute,
    sno.Subst AS subject_order_subst,
    ct.Fk_Spec_Treat AS special_treatment_id
FROM newstud.dbo.Comp_Term AS ct
INNER JOIN newstud.dbo.Sub_Plan AS sp
    ON sp.NFirm = ct.NFirm
   AND sp.PrK_Sub_Plan = ct.FK_Sub_Plan
   AND sp.FK_Plan = @educ_plan_id
INNER JOIN newstud.dbo.Subject_Name_Order AS sno
    ON sno.NFirm = ct.NFirm
   AND sno.PrK_Subject_Order = ct.CodOrderID
   AND sno.FK_Plan = @educ_plan_id
INNER JOIN newstud.dbo.Subject_Name AS sn
    ON sn.NFirm = sno.Sub_NFirm
   AND sn.PrK_Subject_Name = sno.FK_Subject_Name
WHERE ct.NFirm = @nfirm
  AND ct.Num_Term = @num_term
  AND ct.Beg_Act <= @year_enter
  AND (ct.End_Act = 0 OR ct.End_Act >= @year_enter)
  AND (
      ISNULL(ct.Lect_Load, 0) > 0
      OR ISNULL(ct.Sem_Load, 0) > 0
      OR ISNULL(ct.Lab_Load, 0) > 0
      OR ISNULL(ct.Pract_Load, 0) > 0
  )
ORDER BY sno.FK_Subject_Name, ct.FK_Sub_Plan, ct.PrK_Comp_Term;

SELECT
    subplanLink.subplan_id,
    COUNT(*) AS audience_count,
    SUM(CASE WHEN a.is_active = 1 THEN 1 ELSE 0 END) AS active_audience_count,
    COUNT(DISTINCT am.student_id) AS distinct_student_count
FROM msu_sched.dbo.Audience AS a
INNER JOIN msu_sched.dbo.AudiencePlan AS planLink
    ON planLink.audience_id = a.id
   AND planLink.nfirm = @nfirm
   AND planLink.plan_id = @educ_plan_id
INNER JOIN msu_sched.dbo.AudienceSubplan AS subplanLink
    ON subplanLink.audience_id = a.id
   AND subplanLink.nfirm = @nfirm
LEFT JOIN msu_sched.dbo.AudienceMember AS am
    ON am.audience_id = a.id
   AND (am.valid_from IS NULL OR am.valid_from <= SYSUTCDATETIME())
   AND (am.valid_to IS NULL OR am.valid_to >= SYSUTCDATETIME())
WHERE a.faculty_id = @nfirm
  AND a.timetable_id = @timetable_id
  AND a.year_enter = @year_enter
  AND a.num_term = @num_term
GROUP BY subplanLink.subplan_id
ORDER BY subplanLink.subplan_id;

SELECT TOP (100)
    link.series_id,
    link.sub_plan_id,
    link.comp_term_id,
    link.subject_id,
    link.class_type_id,
    link.hours_per_week,
    link.weeks_count,
    link.audience_id,
    s.subplan_id AS series_subplan_id,
    s.hoursLoad,
    s.weeks_count AS series_weeks_count
FROM msu_sched.dbo.x_Series_PlanLoad AS link
INNER JOIN msu_sched.dbo.Series AS s
    ON s.id = link.series_id
WHERE link.nfirm = @nfirm
  AND link.educ_plan_id = @educ_plan_id
  AND link.year_enter = @year_enter
  AND link.num_term = @num_term
ORDER BY link.series_id, link.sub_plan_id, link.comp_term_id, link.class_type_id;
