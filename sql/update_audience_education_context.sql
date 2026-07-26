USE [NewStud];
GO

/*
  Совместимый файл для старого имени.

  Старый ремонтный скрипт больше не используется: он предполагал, что уровень
  образования и форма обучения являются ручными обязательными полями состава.

  Текущая модель:
  - msu_sched.dbo.Audience.education_form_id и education_level_id — вычисляемый кэш;
  - однозначный результат сохраняется в кэш;
  - смешанный или неизвестный результат сохраняется как NULL;
  - подробные источники расчёта нужно смотреть в функции/запросе вычисления контекста.

  Для диагностики и пересчёта используйте:
  sql/recalculate_audience_education_context.sql

  По умолчанию ниже только безопасная сводка, без изменения данных.
*/

DECLARE @audience_id INT = NULL;
DECLARE @apply_changes BIT = 0;

SELECT
    audience.id,
    audience.[Name],
    audience.education_level_id,
    level_ref.[name] AS education_level_name,
    audience.education_form_id,
    form_ref.[name] AS education_form_name,
    CASE
        WHEN @apply_changes = 1
            THEN N'Откройте sql/recalculate_audience_education_context.sql: пересчёт выполняется там.'
        ELSE N'Диагностика без изменений. Для пересчёта откройте sql/recalculate_audience_education_context.sql.'
    END AS note
FROM msu_sched.dbo.Audience AS audience
LEFT JOIN msu_sched.dbo.Educ_Level AS level_ref
    ON level_ref.id = audience.education_level_id
LEFT JOIN msu_sched.dbo.Educ_Form AS form_ref
    ON form_ref.id = audience.education_form_id
WHERE @audience_id IS NULL
   OR audience.id = @audience_id
ORDER BY audience.[Name], audience.id;
