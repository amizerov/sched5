/*
  Проверка обязательного уровня образования и формы обучения состава.

  Файл можно запускать непосредственно в SSMS. Перед запуском укажите
  существующий идентификатор состава в @audience_id.

  Запрос ничего не изменяет в базе.
*/

DECLARE @audience_id INT = 146;

SELECT
    planLink.plan_id,
    educPlan.[Name_Plan] AS plan_name,
    educPlan.Fk_Form_Educ AS education_form_id,
    levels.min_level_id,
    levels.max_level_id
FROM msu_sched.dbo.AudiencePlan AS planLink
INNER JOIN NewStud.dbo.Educ_Plan AS educPlan
    ON educPlan.NFirm = planLink.nfirm
   AND educPlan.PrK_Plan = planLink.plan_id
OUTER APPLY
(
    SELECT
        MIN(mappedLevel.education_level_id) AS min_level_id,
        MAX(mappedLevel.education_level_id) AS max_level_id
    FROM
    (
        SELECT
            CASE
                WHEN educPlan.FK_Type IN (1, 3) AND specialty.FK_Type_Spec = 1 THEN 1
                WHEN educPlan.FK_Type IN (1, 3) AND specialty.FK_Type_Spec = 2 THEN 2
                WHEN educPlan.FK_Type = 2 AND specialty.FK_Type_Spec = 2 THEN 3
                ELSE NULL
            END AS education_level_id
        FROM NewStud.dbo.Sub_Plan AS mainSubplan
        INNER JOIN NewStud.dbo.Sub_Plan_Spec AS subplanSpecialty
            ON subplanSpecialty.NFirm = mainSubplan.NFirm
           AND subplanSpecialty.FK_Sub_Plan = mainSubplan.PrK_Sub_Plan
        INNER JOIN NewStud.dbo.Spec AS specialty
            ON specialty.PrK_Spec = subplanSpecialty.FK_Spec
        WHERE mainSubplan.NFirm = educPlan.NFirm
          AND mainSubplan.FK_Plan = educPlan.PrK_Plan
          AND mainSubplan.Sub_Plan_Num = 0
    ) AS mappedLevel
) AS levels
WHERE planLink.audience_id = @audience_id;

SELECT
    child.id,
    child.[Name] AS child_name,
    child.education_level_id,
    child.education_form_id
FROM msu_sched.dbo.AudiencePart AS part
INNER JOIN msu_sched.dbo.Audience AS child
    ON child.id = part.child_audience_id
WHERE part.parent_audience_id = @audience_id;
