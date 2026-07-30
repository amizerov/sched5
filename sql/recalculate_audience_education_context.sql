USE [NewStud];
GO

/*
  Пересчёт вычисляемого контекста составов слушателей.

  Важно:
  - msu_sched.dbo.Audience.education_form_id и education_level_id — это кэш,
    а не ручные атрибуты редактора.
  - Если состав смешивает разные формы обучения или уровни образования,
    соответствующая колонка кэша должна быть NULL.
  - Скрипт по умолчанию работает в диагностическом режиме и ничего не меняет.
*/

DECLARE @audience_id INT = NULL;      -- NULL = проверить все составы
DECLARE @apply_changes BIT = 0;       -- 0 = только показать, 1 = обновить кэш

IF OBJECT_ID('tempdb..#TargetAudiences') IS NOT NULL DROP TABLE #TargetAudiences;
IF OBJECT_ID('tempdb..#AudienceTree') IS NOT NULL DROP TABLE #AudienceTree;
IF OBJECT_ID('tempdb..#AudienceContextRows') IS NOT NULL DROP TABLE #AudienceContextRows;
IF OBJECT_ID('tempdb..#AudienceContextResult') IS NOT NULL DROP TABLE #AudienceContextResult;

CREATE TABLE #TargetAudiences
(
  audience_id INT NOT NULL PRIMARY KEY
);

INSERT INTO #TargetAudiences(audience_id)
SELECT audience.id
FROM msu_sched.dbo.Audience AS audience
WHERE @audience_id IS NULL
   OR audience.id = @audience_id;

CREATE TABLE #AudienceTree
(
  root_audience_id INT NOT NULL,
  audience_id INT NOT NULL,
  visited_path NVARCHAR(MAX) NOT NULL
);

;WITH AudienceTree AS
(
  SELECT
    target.audience_id AS root_audience_id,
    target.audience_id AS audience_id,
    CAST(N',' + CAST(target.audience_id AS NVARCHAR(20)) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM #TargetAudiences AS target

  UNION ALL

  SELECT
    tree.root_audience_id,
    part.child_audience_id AS audience_id,
    CAST(tree.visited_path + CAST(part.child_audience_id AS NVARCHAR(20)) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePart AS part
    ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS NVARCHAR(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #AudienceTree(root_audience_id, audience_id, visited_path)
SELECT DISTINCT root_audience_id, audience_id, visited_path
FROM AudienceTree
OPTION (MAXRECURSION 50);

CREATE TABLE #AudienceContextRows
(
  root_audience_id INT NOT NULL,
  source_type NVARCHAR(20) NOT NULL,
  source_id INT NULL,
  source_audience_id INT NOT NULL,
  nfirm INT NOT NULL,
  plan_id INT NOT NULL,
  plan_name NVARCHAR(500) NULL,
  plan_type_id INT NULL,
  subplan_id INT NULL,
  subplan_name NVARCHAR(500) NULL,
  education_form_id INT NULL,
  education_form_name NVARCHAR(255) NULL,
  education_level_id INT NULL,
  education_level_name NVARCHAR(255) NULL
);

;WITH PlanLinks AS
(
  SELECT
    tree.root_audience_id,
    N'plan' AS source_type,
    link.id AS source_id,
    tree.audience_id AS source_audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    main_subplan.PrK_Sub_Plan AS subplan_id,
    main_subplan.Sub_Plan_Name AS subplan_name,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM #AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudiencePlan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = link.nfirm
   AND educ_plan.PrK_Plan = link.plan_id
  LEFT JOIN dbo.Sub_Plan AS main_subplan
    ON main_subplan.NFirm = educ_plan.Nfirm
   AND main_subplan.FK_Plan = educ_plan.PrK_Plan
   AND main_subplan.Sub_Plan_Num = 0
),
SubplanLinks AS
(
  SELECT
    tree.root_audience_id,
    N'subplan' AS source_type,
    link.id AS source_id,
    tree.audience_id AS source_audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    subplan.PrK_Sub_Plan AS subplan_id,
    subplan.Sub_Plan_Name AS subplan_name,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM #AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudienceSubplan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Sub_Plan AS subplan
    ON subplan.NFirm = link.nfirm
   AND subplan.PrK_Sub_Plan = link.subplan_id
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = subplan.NFirm
   AND educ_plan.PrK_Plan = subplan.FK_Plan
),
GroupLinks AS
(
  SELECT
    tree.root_audience_id,
    N'group' AS source_type,
    link.id AS source_id,
    tree.audience_id AS source_audience_id,
    link.nfirm,
    educ_plan.PrK_Plan AS plan_id,
    educ_plan.Name_Plan AS plan_name,
    educ_plan.FK_Type AS plan_type_id,
    COALESCE(group_subplan.PrK_Sub_Plan, main_subplan.PrK_Sub_Plan) AS subplan_id,
    COALESCE(group_subplan.Sub_Plan_Name, main_subplan.Sub_Plan_Name) AS subplan_name,
    educ_plan.Fk_Form_Educ AS form_source_id
  FROM #AudienceTree AS tree
  INNER JOIN msu_sched.dbo.AudienceGroup AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN dbo.Group_Stud AS student_group
    ON student_group.Nfirm = link.nfirm
   AND student_group.PrK_Group_Stud = link.group_id
  INNER JOIN dbo.Plan_Year_Enter AS plan_year
    ON plan_year.Nfirm = student_group.Nfirm
   AND plan_year.PrK_Plan_Year = student_group.FK_Plan_Year
  INNER JOIN dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = plan_year.Nfirm
   AND educ_plan.PrK_Plan = plan_year.FK_Plan
  LEFT JOIN dbo.Sub_Plan AS group_subplan
    ON group_subplan.NFirm = student_group.Nfirm
   AND group_subplan.PrK_Sub_Plan = student_group.FK_Sub_Plan
  LEFT JOIN dbo.Sub_Plan AS main_subplan
    ON main_subplan.NFirm = educ_plan.Nfirm
   AND main_subplan.FK_Plan = educ_plan.PrK_Plan
   AND main_subplan.Sub_Plan_Num = 0
),
RawContext AS
(
  SELECT * FROM PlanLinks
  UNION ALL
  SELECT * FROM SubplanLinks
  UNION ALL
  SELECT * FROM GroupLinks
),
PlanLevelCandidates AS
(
  SELECT DISTINCT
    raw_context.nfirm,
    raw_context.plan_id,
    raw_context.plan_type_id,
    CASE
      WHEN raw_context.plan_type_id IN (1, 3)
       AND specialty.FK_Type_Spec = 1 THEN 1
      WHEN raw_context.plan_type_id IN (1, 3)
       AND specialty.FK_Type_Spec = 2 THEN 2
      WHEN raw_context.plan_type_id = 2
       AND specialty.FK_Type_Spec = 2 THEN 3
      ELSE NULL
    END AS refined_level_id
  FROM RawContext AS raw_context
  LEFT JOIN dbo.Sub_Plan_Spec AS subplan_specialty
    ON subplan_specialty.NFirm = raw_context.nfirm
   AND subplan_specialty.FK_Sub_Plan = raw_context.subplan_id
  LEFT JOIN dbo.Spec AS specialty
    ON specialty.PrK_Spec = subplan_specialty.FK_Spec
),
ResolvedPlanLevels AS
(
  SELECT
    candidate.nfirm,
    candidate.plan_id,
    COUNT(DISTINCT candidate.refined_level_id) AS refined_level_count,
    MAX(candidate.refined_level_id) AS refined_level_id
  FROM PlanLevelCandidates AS candidate
  GROUP BY candidate.nfirm, candidate.plan_id
)
INSERT INTO #AudienceContextRows
(
  root_audience_id,
  source_type,
  source_id,
  source_audience_id,
  nfirm,
  plan_id,
  plan_name,
  plan_type_id,
  subplan_id,
  subplan_name,
  education_form_id,
  education_form_name,
  education_level_id,
  education_level_name
)
SELECT DISTINCT
  raw_context.root_audience_id,
  raw_context.source_type,
  raw_context.source_id,
  raw_context.source_audience_id,
  raw_context.nfirm,
  raw_context.plan_id,
  raw_context.plan_name,
  raw_context.plan_type_id,
  raw_context.subplan_id,
  raw_context.subplan_name,
  form_dictionary.id AS education_form_id,
  COALESCE(form_dictionary.[name], form_source.Name_Form_Educ) AS education_form_name,
  CASE
    WHEN resolved_level.refined_level_count > 1 THEN NULL
    ELSE COALESCE(refined_level.id, fallback_level.id)
  END AS education_level_id,
  CASE
    WHEN resolved_level.refined_level_count > 1 THEN NULL
    ELSE COALESCE(refined_level.[name], fallback_level.[name])
  END AS education_level_name
FROM RawContext AS raw_context
LEFT JOIN dbo.Form_Education AS form_source
  ON form_source.PrK_Form_Educ = raw_context.form_source_id
LEFT JOIN msu_sched.dbo.Educ_Form AS form_dictionary
  ON form_dictionary.id = raw_context.form_source_id
LEFT JOIN ResolvedPlanLevels AS resolved_level
  ON resolved_level.nfirm = raw_context.nfirm
 AND resolved_level.plan_id = raw_context.plan_id
LEFT JOIN msu_sched.dbo.Educ_Level AS refined_level
  ON refined_level.id = resolved_level.refined_level_id
 AND resolved_level.refined_level_count = 1
LEFT JOIN msu_sched.dbo.Educ_Level AS fallback_level
  ON fallback_level.code_1c = raw_context.plan_type_id;

;WITH FormStats AS
(
  SELECT
    target.audience_id,
    COUNT(context_row.root_audience_id) AS source_count,
    COUNT(DISTINCT context_row.education_form_id) AS distinct_value_count,
    SUM(CASE WHEN context_row.root_audience_id IS NOT NULL AND context_row.education_form_id IS NULL THEN 1 ELSE 0 END) AS unknown_count
  FROM #TargetAudiences AS target
  LEFT JOIN #AudienceContextRows AS context_row
    ON context_row.root_audience_id = target.audience_id
  GROUP BY target.audience_id
),
LevelSourcePreference AS
(
  SELECT
    context_row.root_audience_id AS audience_id,
    CASE
      WHEN SUM(CASE WHEN context_row.source_type = N'subplan' THEN 1 ELSE 0 END) > 0 THEN N'subplan'
      WHEN SUM(CASE WHEN context_row.source_type = N'group' THEN 1 ELSE 0 END) > 0 THEN N'group'
      ELSE N'plan'
    END AS preferred_source_type
  FROM #AudienceContextRows AS context_row
  GROUP BY context_row.root_audience_id
),
LevelStats AS
(
  SELECT
    target.audience_id,
    COUNT(context_row.root_audience_id) AS source_count,
    COUNT(DISTINCT context_row.education_level_id) AS distinct_value_count,
    SUM(CASE WHEN context_row.root_audience_id IS NOT NULL AND context_row.education_level_id IS NULL THEN 1 ELSE 0 END) AS unknown_count
  FROM #TargetAudiences AS target
  LEFT JOIN LevelSourcePreference AS preference
    ON preference.audience_id = target.audience_id
  LEFT JOIN #AudienceContextRows AS context_row
    ON context_row.root_audience_id = target.audience_id
   AND context_row.source_type = preference.preferred_source_type
  GROUP BY target.audience_id
),
SingleForm AS
(
  SELECT DISTINCT context_row.root_audience_id AS audience_id, context_row.education_form_id
  FROM #AudienceContextRows AS context_row
  INNER JOIN FormStats AS stats
    ON stats.audience_id = context_row.root_audience_id
   AND stats.source_count > 0
   AND stats.distinct_value_count = 1
   AND stats.unknown_count = 0
  WHERE context_row.education_form_id IS NOT NULL
),
SingleLevel AS
(
  SELECT DISTINCT context_row.root_audience_id AS audience_id, context_row.education_level_id
  FROM #AudienceContextRows AS context_row
  INNER JOIN LevelSourcePreference AS preference
    ON preference.audience_id = context_row.root_audience_id
   AND preference.preferred_source_type = context_row.source_type
  INNER JOIN LevelStats AS stats
    ON stats.audience_id = context_row.root_audience_id
   AND stats.source_count > 0
   AND stats.distinct_value_count = 1
   AND stats.unknown_count = 0
  WHERE context_row.education_level_id IS NOT NULL
)
SELECT
  audience.id AS audience_id,
  audience.[Name] AS audience_name,
  audience.education_form_id AS old_education_form_id,
  single_form.education_form_id AS computed_education_form_id,
  CASE
    WHEN form_stats.source_count = 0 THEN N'unknown'
    WHEN form_stats.distinct_value_count = 1 AND form_stats.unknown_count = 0 THEN N'single'
    WHEN form_stats.distinct_value_count > 1 THEN N'mixed'
    ELSE N'unknown'
  END AS form_status,
  audience.education_level_id AS old_education_level_id,
  single_level.education_level_id AS computed_education_level_id,
  CASE
    WHEN level_stats.source_count = 0 THEN N'unknown'
    WHEN level_stats.distinct_value_count = 1 AND level_stats.unknown_count = 0 THEN N'single'
    WHEN level_stats.distinct_value_count > 1 THEN N'mixed'
    ELSE N'unknown'
  END AS level_status,
  form_stats.source_count AS context_source_count,
  CASE
    WHEN form_stats.source_count = 0 THEN N'Нет источников учебного контекста'
    WHEN form_stats.distinct_value_count > 1 OR level_stats.distinct_value_count > 1 THEN N'Смешанный контекст: кэш будет очищен до NULL по смешанным измерениям'
    WHEN form_stats.unknown_count > 0 OR level_stats.unknown_count > 0 THEN N'Есть источники без распознанной формы или уровня'
    ELSE N'Контекст однозначно вычислен'
  END AS reason,
  CASE
    WHEN ISNULL(audience.education_form_id, -1) <> ISNULL(single_form.education_form_id, -1)
      OR ISNULL(audience.education_level_id, -1) <> ISNULL(single_level.education_level_id, -1)
      THEN N'UPDATE CACHE'
    ELSE N'NO CHANGE'
  END AS action
INTO #AudienceContextResult
FROM #TargetAudiences AS target
INNER JOIN msu_sched.dbo.Audience AS audience
  ON audience.id = target.audience_id
INNER JOIN FormStats AS form_stats
  ON form_stats.audience_id = audience.id
INNER JOIN LevelStats AS level_stats
  ON level_stats.audience_id = audience.id
LEFT JOIN SingleForm AS single_form
  ON single_form.audience_id = audience.id
LEFT JOIN SingleLevel AS single_level
  ON single_level.audience_id = audience.id;

IF @apply_changes = 1
BEGIN
  UPDATE audience
     SET education_form_id = result.computed_education_form_id,
         education_level_id = result.computed_education_level_id,
         updated_at = SYSUTCDATETIME()
  FROM msu_sched.dbo.Audience AS audience
  INNER JOIN #AudienceContextResult AS result
    ON result.audience_id = audience.id
  WHERE ISNULL(audience.education_form_id, -1) <> ISNULL(result.computed_education_form_id, -1)
     OR ISNULL(audience.education_level_id, -1) <> ISNULL(result.computed_education_level_id, -1);
END;

SELECT
  result.audience_id,
  result.audience_name,
  result.old_education_form_id,
  result.computed_education_form_id,
  result.form_status,
  result.old_education_level_id,
  result.computed_education_level_id,
  result.level_status,
  result.context_source_count,
  result.reason,
  result.action
FROM #AudienceContextResult AS result
ORDER BY result.action DESC, result.audience_name, result.audience_id;

SELECT
  context_row.root_audience_id AS audience_id,
  context_row.source_type,
  context_row.source_id,
  context_row.source_audience_id,
  context_row.nfirm,
  context_row.plan_id,
  context_row.plan_name,
  context_row.subplan_id,
  context_row.subplan_name,
  context_row.education_form_id,
  context_row.education_form_name,
  context_row.education_level_id,
  context_row.education_level_name
FROM #AudienceContextRows AS context_row
ORDER BY context_row.root_audience_id, context_row.plan_name, context_row.subplan_name, context_row.source_type;
