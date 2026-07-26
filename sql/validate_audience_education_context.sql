USE [NewStud];
GO

/*
  Совместимый диагностический файл для старого имени.

  Текущая модель:
  - msu_sched.dbo.Audience.education_form_id и education_level_id не вводятся вручную;
  - эти колонки являются кэшем однозначно вычисленного учебного контекста;
  - если состав смешанный или контекст неизвестен, соответствующий кэш должен быть NULL;
  - подробности расчёта смотрите в sql/recalculate_audience_education_context.sql.

  Этот файл ничего не изменяет. Для полного пересчёта используйте:
  sql/recalculate_audience_education_context.sql
*/

DECLARE @audience_id INT = 146;

SELECT
    audience.id,
    audience.[Name],
    audience.education_level_id,
    level_ref.[name] AS education_level_name,
    audience.education_form_id,
    form_ref.[name] AS education_form_name,
    CASE
        WHEN audience.education_level_id IS NULL THEN N'level cache is NULL: mixed or unknown'
        ELSE N'level cache is set'
    END AS level_cache_status,
    CASE
        WHEN audience.education_form_id IS NULL THEN N'form cache is NULL: mixed or unknown'
        ELSE N'form cache is set'
    END AS form_cache_status
FROM msu_sched.dbo.Audience AS audience
LEFT JOIN msu_sched.dbo.Educ_Level AS level_ref
    ON level_ref.id = audience.education_level_id
LEFT JOIN msu_sched.dbo.Educ_Form AS form_ref
    ON form_ref.id = audience.education_form_id
WHERE audience.id = @audience_id;

SELECT
    N'Для полной диагностики источников и безопасного пересчёта откройте sql/recalculate_audience_education_context.sql' AS next_step;
