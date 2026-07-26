USE [msu_sched];
GO

/*
  Заполнение уровня образования и формы обучения у ранее созданных составов.

  Скрипт обновляет только составы, для которых все связанные учебные планы
  однозначно относятся к одному уровню и одной форме обучения.
  Смешанные и нераспознанные составы выводятся в диагностике и не изменяются.
*/

DECLARE @apply_changes bit = 1;

IF OBJECT_ID(N'tempdb..#AudienceEducationContext', N'U') IS NOT NULL
    DROP TABLE #AudienceEducationContext;

;WITH PlanSpecRows AS
(
    SELECT DISTINCT
        planLink.audience_id,
        planLink.nfirm,
        planLink.plan_id,
        educPlan.Fk_Form_Educ AS education_form_id,
        CASE
            WHEN educPlan.FK_Type IN (1, 3) AND specialty.FK_Type_Spec = 1 THEN 1
            WHEN educPlan.FK_Type IN (1, 3) AND specialty.FK_Type_Spec = 2 THEN 2
            WHEN educPlan.FK_Type = 2 AND specialty.FK_Type_Spec = 2 THEN 3
            ELSE NULL
        END AS education_level_id
    FROM dbo.AudiencePlan AS planLink
    INNER JOIN NewStud.dbo.Educ_Plan AS educPlan
      ON educPlan.NFirm = planLink.nfirm
     AND educPlan.PrK_Plan = planLink.plan_id
    INNER JOIN NewStud.dbo.Sub_Plan AS mainSubplan
      ON mainSubplan.NFirm = educPlan.NFirm
     AND mainSubplan.FK_Plan = educPlan.PrK_Plan
     AND mainSubplan.Sub_Plan_Num = 0
    INNER JOIN NewStud.dbo.Sub_Plan_Spec AS subplanSpecialty
      ON subplanSpecialty.NFirm = mainSubplan.NFirm
     AND subplanSpecialty.FK_Sub_Plan = mainSubplan.PrK_Sub_Plan
    INNER JOIN NewStud.dbo.Spec AS specialty
      ON specialty.PrK_Spec = subplanSpecialty.FK_Spec
),
ValidPlanContext AS
(
    SELECT
        audience_id,
        nfirm,
        plan_id,
        MIN(education_form_id) AS education_form_id,
        MIN(education_level_id) AS education_level_id
    FROM PlanSpecRows
    GROUP BY audience_id, nfirm, plan_id
    HAVING COUNT(*) = COUNT(education_level_id)
       AND COUNT(DISTINCT education_level_id) = 1
       AND COUNT(DISTINCT education_form_id) = 1
),
AudienceContext AS
(
    SELECT
        planLink.audience_id,
        MIN(valid.education_form_id) AS education_form_id,
        MAX(valid.education_form_id) AS max_education_form_id,
        MIN(valid.education_level_id) AS education_level_id,
        MAX(valid.education_level_id) AS max_education_level_id,
        COUNT(DISTINCT planLink.plan_id) AS linked_plan_count,
        COUNT(DISTINCT valid.plan_id) AS resolved_plan_count
    FROM dbo.AudiencePlan AS planLink
    LEFT JOIN ValidPlanContext AS valid
      ON valid.audience_id = planLink.audience_id
     AND valid.nfirm = planLink.nfirm
     AND valid.plan_id = planLink.plan_id
    GROUP BY planLink.audience_id
)
SELECT
    audience_id,
    education_level_id,
    education_form_id,
    linked_plan_count
INTO #AudienceEducationContext
FROM AudienceContext
WHERE linked_plan_count = resolved_plan_count
  AND education_level_id = max_education_level_id
  AND education_form_id = max_education_form_id
  AND education_level_id IS NOT NULL
  AND education_form_id IS NOT NULL;

IF @apply_changes = 1
BEGIN
    UPDATE audience
       SET education_level_id =
             CASE
               WHEN audience.education_level_id IS NULL OR audience.education_level_id <= 0
                 THEN context.education_level_id
               ELSE audience.education_level_id
             END,
           education_form_id =
             CASE
               WHEN audience.education_form_id IS NULL OR audience.education_form_id <= 0
                 THEN context.education_form_id
               ELSE audience.education_form_id
             END,
           updated_at = SYSUTCDATETIME()
    FROM dbo.Audience AS audience
    INNER JOIN #AudienceEducationContext AS context
      ON context.audience_id = audience.id
    WHERE audience.education_level_id IS NULL
       OR audience.education_level_id <= 0
       OR audience.education_form_id IS NULL
       OR audience.education_form_id <= 0;
END;

SELECT
    audience.id,
    audience.[Name],
    audience.education_level_id,
    levelDictionary.[name] AS education_level_name,
    audience.education_form_id,
    formDictionary.[name] AS education_form_name,
    context.linked_plan_count
FROM dbo.Audience AS audience
LEFT JOIN #AudienceEducationContext AS context
  ON context.audience_id = audience.id
LEFT JOIN dbo.Educ_Level AS levelDictionary
  ON levelDictionary.id = audience.education_level_id
LEFT JOIN dbo.Educ_Form AS formDictionary
  ON formDictionary.id = audience.education_form_id
ORDER BY audience.[Name], audience.id;

SELECT
    audience.id,
    audience.[Name],
    audience.education_level_id,
    audience.education_form_id,
    N'Требуется ручной выбор уровня и формы: связанные планы отсутствуют, неоднозначны или смешаны.' AS diagnostic
FROM dbo.Audience AS audience
LEFT JOIN #AudienceEducationContext AS context
  ON context.audience_id = audience.id
WHERE context.audience_id IS NULL
   OR audience.education_level_id IS NULL
   OR audience.education_level_id <= 0
   OR audience.education_form_id IS NULL
   OR audience.education_form_id <= 0
ORDER BY audience.[Name], audience.id;

DROP TABLE #AudienceEducationContext;
GO
