# Составы слушателей

Страница требует разрешение раздела `section.groups.view`.

Экран хранит канонические учебные группы, подгруппы, потоки и произвольные компании слушателей. Состав может быть собран из нескольких планов, подпланов, групп, студентов и дочерних составов. Уровень образования и форма обучения не вводятся вручную: система вычисляет их по фактическим связям состава и сохраняет в `Audience` только как кэш для быстрых фильтров.

Эта страница описывает работу пользователя и проверочные запросы. Почему preview текущей серии, пересчёт существующего состава и валидатор нагрузки используют разные источники, объяснено в [архитектуре учебного контекста состава](../architecture/audience-education-context.md).

## Назначение

В реестре рядом с типом состава показываются курс, вычисленный уровень образования и форма обучения: названия уровня и формы берутся из справочников `Educ_Level` и `Educ_Form` по кэшу состава. Если кэш смешанный или неизвестный, в колонке остаётся `—`. Счётчики показаны компактно: колонка **Планы/пп** выводит количество планов и подпланов через дробь, например `1/15`; колонка **Студенты** выводит эффективную численность и число исходных групп, например `85/14гр`. Для потока сначала учитываются фактические уникальные `AudienceMember`, затем собственный `Audience.expected_count`, а при их отсутствии — сумма `expected_count` активных дочерних учебных групп. Числом групп потока считается количество этих активных дочерних групп из `AudiencePart`. Поэтому поток с заданной ручной численностью групп не получает отметку «Пустой». Все заголовки колонок сортируют загруженный список по возрастанию и убыванию. Таблица подстраивается под ширину блока без горизонтальной прокрутки.

> **Реестр** Показывает сохранённые `Audience` выбранного факультета и расписания с численностью, связями и использованием в сериях.

> **Состав занятия** Серии и занятия ссылаются на составы, а не на текстовое имя группы. Это даёт точную проверку пересечений слушателей.

> **Несколько источников** Один поток может объединять академические группы, планы, подпланы, дочерние составы и отдельных студентов.

> **Не лжём кэшем** Если связи дают неоднозначный уровень или форму, в кэш пишется `NULL` , а подробности показываются в диагностике контекста.

## Контекст и фильтры

После выбора факультета страница автоматически находит его единственное рабочее расписание (`Timetable.is_working = 1`). Последнее расписание, открытое пользователем в редакторе, на этот выбор не влияет; отдельного поля выбора расписания на странице составов нет. Учебный год и календарный семестр рабочего расписания показываются под заголовком как статическая информация и не редактируются в панели фильтров. В этой же строке показываются вычисляемые значения для выбранного курса: год поступления, семестр обучения и количество студентов. Панель фильтров остаётся одной строкой выбора: курс, уровень образования, форма обучения, учебный план и подплан. Поиск по названию и кнопка «Новый состав» находятся в заголовке таблицы «Сохранённые составы». Отдельных фильтров по типу и статусу состава на странице нет.

Список подпланов не скрывает строки с нулевым текущим контингентом: наличие дисциплин определяется каноническим `sql/fetch_plan_disciplines.sql`, а ноль студентов означает пока не определённый состав, а не отсутствие плановой нагрузки.

На широком экране страница занимает высоту окна браузера без общей вертикальной прокрутки: шапка, фильтры, реестр и футер остаются видимыми одновременно. Реестр получает всё свободное место между фильтрами и футером; при большом числе строк прокручивается только область таблицы, а заголовок колонок остаётся закреплённым.

В диалоге «Участники состава» группу или отдельного студента можно включить и исключить кликом по всей строке, а не только по чекбоксу. Для клавиатуры строка переключается клавишами `Enter` и `Пробел`. Кнопки дополнительных действий внутри строки работают отдельно и не меняют выбор.

| Поле | Поведение |
| --- | --- |
| Расписание | Автоматически берётся строка `Timetable` с `is_working = 1` для выбранного факультета. На странице не выбирается. Если рабочее расписание не назначено, создание состава недоступно и страница сообщает причину. |
| Уровень образования | Фильтрует по вычисленному `Audience.education_level_id`. Смешанные и неизвестные составы имеют `NULL` и не попадают в точный фильтр. |
| Форма обучения | Фильтрует по вычисленному `Audience.education_form_id`. Значение не вводится пользователем в редакторе. |
| План и подплан | Фильтруют по связям `AudiencePlan` и `AudienceSubplan`. Один состав может иметь несколько таких связей. |

## Уровень образования и форма обучения

`Audience.education_form_id` и `Audience.education_level_id` — это не ручные атрибуты, а кэш однозначно вычисленного результата. Сервер игнорирует значения этих полей, если они пришли из браузера, и после сохранения связей пересчитывает их сам.

Форма обучения наследуется от связанного `Educ_Plan`. Уровень образования определяется на уровне уникального учебного плана `NFirm + FK_Plan`, а не отдельно для каждого подплана. Сначала сервер уточняет уровень по имеющимся строкам `Sub_Plan_Spec → Spec.FK_Type_Spec` и формуле `Educ_Plan.FK_Type + Spec.FK_Type_Spec`. Если у плана нет ни одного распознанного уточнения, используется fallback `Educ_Plan.FK_Type → Educ_Level.code_1c`. Фактические подпланы состава выбираются сначала по явным связям `AudienceSubplan`, затем по подпланам связанных академических групп, и только если таких данных нет — по основному подплану учебного плана. Отсутствие собственной специальности у отдельного подплана не делает уровень неизвестным. Если разные планы состава дают разные уровни, кэш уровня становится `NULL`.

> **Однозначный состав** Все планы, подпланы, группы и дочерние составы указывают на одну форму и один уровень. В `Audience` сохраняются эти два id.

> **Смешанный состав** Если найдено несколько форм или уровней, соответствующая колонка кэша становится `NULL` . Это честнее, чем записывать одно случайное значение.

> **Неизвестный контекст** Если у источников не удалось определить форму или уровень, кэш также становится `NULL` , а редактор показывает предупреждение.

> **Подробности** Редактор показывает рассчитанные значения, предупреждения и список планов/подпланов, из которых получен результат.

> **Внимание.** Смешивать планы и подпланы в одном составе можно, но кэш уровня/формы заполняется только когда итог однозначен. Если итог смешанный, подробный контекст надо смотреть в блоке диагностики состава или через SQL-скрипт пересчёта.

## Планы, подпланы и участники

| Связь | Кардинальность | Назначение |
| --- | --- | --- |
| `Audience ↔ Educ_Plan` | многие ко многим | `AudiencePlan` хранит планы, явно представленные составом. |
| `Audience ↔ Sub_Plan` | многие ко многим | `AudienceSubplan` хранит подпланы, в том числе выведенные из академических групп. |
| `Audience → Educ_Level` | кэш | Однозначно вычисленный уровень. Если уровень смешанный или неизвестный — `NULL`. |
| `Audience → Educ_Form` | кэш | Однозначно вычисленная форма. Если форма смешанная или неизвестная — `NULL`. |
| `Audience ↔ Group_Stud` | многие ко многим | `AudienceGroup` связывает состав с исходными академическими группами. |
| `Audience ↔ Student` | многие ко многим | `AudienceMember` хранит отдельных участников. |
| `Audience ↔ Audience` | многие ко многим | `AudiencePart` позволяет собирать поток из меньших составов. |

## Редактор состава

1. Нажмите «Новый состав» в заголовке таблицы «Сохранённые составы» или откройте строку реестра.
2. В одной строке укажите название и тип, затем при необходимости заполните описание и ожидаемую численность для потока или виртуального состава. Новый состав создаётся активным автоматически.
3. Для учебной группы выберите учебный план. Редактор сразу включит основной подплан и не позволит его отключить.
4. Нажмите кнопку «Выбрано: N» в поле «Подпланы». В отдельном диалоге основной подплан уже включён; через поиск можно отметить один или несколько дополнительных подпланов и подтвердить выбор. Если контингент уже есть в NewStud, откройте «Участники» и выберите исходную группу. Плановую группу можно сохранить и без участников: у неё будут связи `AudiencePlan` и `AudienceSubplan`, но не будет строк `AudienceGroup` и `AudienceMember`.
   На вкладке «Студенты» доступен активный контингент выбранного плана за текущий год набора; отдельных студентов можно включить в состав вручную.
5. Сохраните. Сервер одной транзакцией записывает состав, связи и участников, затем пересчитывает кэш уровня/формы для состава и его родительских потоков.

> Если состав уже открыт после сохранения, блок «Учебный контекст» показывает рассчитанный уровень, форму, предупреждения и источники расчёта. Для нового несохранённого состава контекст появляется после первого сохранения.

Подгруппу можно создать сразу, указав родительскую учебную группу и выбрав студентов или задав плановую численность. Если у подгруппы нет собственных связей с учебным контекстом, список «Сохранённые составы» использует уровень, форму обучения и учебный план родительской группы. Фильтр по подплану использует явную привязку самой подгруппы.

## Переходы и ограничения

| Действие | Маршрут или результат |
| --- | --- |
| Открыть реестр | `/groups` |
| Старый адрес раздела составов | `/schedule/audiences` больше не является отдельной страницей и перенаправляет в `/groups`; `/schedule/audiences?audienceId=ID` перенаправляет в `/groups/ID`. |
| Открыть справку | Кнопка **?** в шапке страницы открывает этот документ. |
| Выбрать состав в серии | Отдельный [диалог выбора состава](audience-picker.md) показывает совместимые составы текущей плановой нагрузки. Пустая плановая учебная группа доступна, если совпадают рабочее расписание, план, подплан, год набора и семестр. Поток из пустых групп также доступен, если содержит хотя бы одну активную локальную группу, а его нормализованные связи `AudiencePlan`/`AudienceSubplan` соответствуют нагрузке; поток без групп блокируется. Допустимый пустой состав получает статус «Контингент не распределён». С ним можно заранее сохранить серию и занятия. После распределения студентов фактический состав используется для дополнительных проверок пересечений. |
| Удалить используемый состав | Удаление блокируется, если состав связан с сериями или занятиями. |

## SQL для самостоятельной проверки

Проверка ручной численности и количества дочерних групп потока:

```sql
USE [msu_sched];
GO

DECLARE @audience_id INT = 365;

SELECT
    parent.id AS audience_id,
    parent.[Name] AS audience_name,
    COUNT(DISTINCT child.id) AS child_group_count,
    SUM(ISNULL(child.expected_count, 0)) AS child_expected_count
FROM dbo.Audience AS parent
INNER JOIN dbo.AudiencePart AS part
    ON part.parent_audience_id = parent.id
INNER JOIN dbo.Audience AS child
    ON child.id = part.child_audience_id
   AND child.AudienceType = N'group'
   AND ISNULL(child.is_active, 1) = 1
WHERE parent.id = @audience_id
GROUP BY parent.id, parent.[Name];
```

Основной диагностический и ремонтный файл: `sql/recalculate_audience_education_context.sql`. По умолчанию он ничего не меняет: `@apply_changes = 0`. Чтобы обновить кэш после просмотра диагностики, поставьте `@apply_changes = 1`.

```sql
USE [NewStud];
GO

DECLARE @audience_id INT = NULL; -- NULL = все составы, либо ID конкретного состава
DECLARE @apply_changes BIT = 0;  -- 0 = только диагностика, 1 = обновить кэш

-- Полный запрос находится в sql/recalculate_audience_education_context.sql.
-- Он строит дерево AudiencePart, собирает источники из AudiencePlan,
-- AudienceSubplan и AudienceGroup, затем вычисляет single/mixed/unknown.
```

Точный запрос для определения уровня образования состава. `Sub_Plan_Spec` не обязателен у каждого подплана, но имеющиеся строки используются для уточнения уровня плана через `Educ_Plan.FK_Type + Spec.FK_Type_Spec`; fallback `Educ_Plan.FK_Type → Educ_Level.code_1c` применяется только если по плану нет распознанных уточнений.

```sql
USE [msu_sched];
GO

DECLARE @audience_id INT = 158;

IF OBJECT_ID('tempdb..#AudienceTree') IS NOT NULL DROP TABLE #AudienceTree;
IF OBJECT_ID('tempdb..#AudienceEducationSources') IS NOT NULL DROP TABLE #AudienceEducationSources;

CREATE TABLE #AudienceTree
(
  root_audience_id INT NOT NULL,
  audience_id INT NOT NULL,
  visited_path NVARCHAR(MAX) NOT NULL
);

;WITH AudienceTree AS
(
  SELECT
    audience.id AS root_audience_id,
    audience.id AS audience_id,
    CAST(N',' + CAST(audience.id AS NVARCHAR(20)) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM dbo.Audience AS audience
  WHERE audience.id = @audience_id

  UNION ALL

  SELECT
    tree.root_audience_id,
    part.child_audience_id AS audience_id,
    CAST(tree.visited_path + CAST(part.child_audience_id AS NVARCHAR(20)) + N',' AS NVARCHAR(MAX)) AS visited_path
  FROM AudienceTree AS tree
  INNER JOIN dbo.AudiencePart AS part
    ON part.parent_audience_id = tree.audience_id
  WHERE CHARINDEX(N',' + CAST(part.child_audience_id AS NVARCHAR(20)) + N',', tree.visited_path) = 0
)
INSERT INTO #AudienceTree (root_audience_id, audience_id, visited_path)
SELECT DISTINCT root_audience_id, audience_id, visited_path
FROM AudienceTree
OPTION (MAXRECURSION 50);

CREATE TABLE #AudienceEducationSources
(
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
  INNER JOIN dbo.AudiencePlan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN NewStud.dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = link.nfirm
   AND educ_plan.PrK_Plan = link.plan_id
  LEFT JOIN NewStud.dbo.Sub_Plan AS main_subplan
    ON main_subplan.NFirm = educ_plan.Nfirm
   AND main_subplan.FK_Plan = educ_plan.PrK_Plan
   AND main_subplan.Sub_Plan_Num = 0
),
SubplanLinks AS
(
  SELECT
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
  INNER JOIN dbo.AudienceSubplan AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN NewStud.dbo.Sub_Plan AS subplan
    ON subplan.NFirm = link.nfirm
   AND subplan.PrK_Sub_Plan = link.subplan_id
  INNER JOIN NewStud.dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = subplan.NFirm
   AND educ_plan.PrK_Plan = subplan.FK_Plan
),
GroupLinks AS
(
  SELECT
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
  INNER JOIN dbo.AudienceGroup AS link
    ON link.audience_id = tree.audience_id
  INNER JOIN NewStud.dbo.Group_Stud AS student_group
    ON student_group.Nfirm = link.nfirm
   AND student_group.PrK_Group_Stud = link.group_id
  INNER JOIN NewStud.dbo.Plan_Year_Enter AS plan_year
    ON plan_year.Nfirm = student_group.Nfirm
   AND plan_year.PrK_Plan_Year = student_group.FK_Plan_Year
  INNER JOIN NewStud.dbo.Educ_Plan AS educ_plan
    ON educ_plan.Nfirm = plan_year.Nfirm
   AND educ_plan.PrK_Plan = plan_year.FK_Plan
  LEFT JOIN NewStud.dbo.Sub_Plan AS group_subplan
    ON group_subplan.NFirm = student_group.Nfirm
   AND group_subplan.PrK_Sub_Plan = student_group.FK_Sub_Plan
  LEFT JOIN NewStud.dbo.Sub_Plan AS main_subplan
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
  LEFT JOIN NewStud.dbo.Sub_Plan_Spec AS subplan_specialty
    ON subplan_specialty.NFirm = raw_context.nfirm
   AND subplan_specialty.FK_Sub_Plan = raw_context.subplan_id
  LEFT JOIN NewStud.dbo.Spec AS specialty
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
INSERT INTO #AudienceEducationSources
(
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
LEFT JOIN NewStud.dbo.Form_Education AS form_source
  ON form_source.PrK_Form_Educ = raw_context.form_source_id
LEFT JOIN dbo.Educ_Form AS form_dictionary
  ON form_dictionary.id = raw_context.form_source_id
LEFT JOIN ResolvedPlanLevels AS resolved_level
  ON resolved_level.nfirm = raw_context.nfirm
 AND resolved_level.plan_id = raw_context.plan_id
LEFT JOIN dbo.Educ_Level AS refined_level
  ON refined_level.id = resolved_level.refined_level_id
 AND resolved_level.refined_level_count = 1
LEFT JOIN dbo.Educ_Level AS fallback_level
  ON fallback_level.code_1c = raw_context.plan_type_id;

SELECT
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
FROM #AudienceEducationSources
ORDER BY plan_name, subplan_name, source_type, source_id;

;WITH UniquePlans AS
(
  SELECT DISTINCT
    nfirm,
    plan_id,
    plan_name,
    education_level_id,
    education_level_name,
    education_form_id,
    education_form_name
  FROM #AudienceEducationSources
)
SELECT
  @audience_id AS audience_id,
  CASE
    WHEN COUNT(*) = 0 THEN N'unknown'
    WHEN COUNT(DISTINCT education_level_id) = 1
     AND COUNT(*) = COUNT(education_level_id) THEN N'single'
    WHEN COUNT(DISTINCT education_level_id) > 1 THEN N'mixed'
    ELSE N'unknown'
  END AS level_status,
  CASE
    WHEN COUNT(DISTINCT education_level_id) = 1
     AND COUNT(*) = COUNT(education_level_id) THEN MAX(education_level_id)
    ELSE NULL
  END AS computed_education_level_id,
  CASE
    WHEN COUNT(DISTINCT education_level_id) = 1
     AND COUNT(*) = COUNT(education_level_id) THEN MAX(education_level_name)
    ELSE NULL
  END AS computed_education_level_name,
  CASE
    WHEN COUNT(*) = 0 THEN N'unknown'
    WHEN COUNT(DISTINCT education_form_id) = 1
     AND COUNT(*) = COUNT(education_form_id) THEN N'single'
    WHEN COUNT(DISTINCT education_form_id) > 1 THEN N'mixed'
    ELSE N'unknown'
  END AS form_status,
  CASE
    WHEN COUNT(DISTINCT education_form_id) = 1
     AND COUNT(*) = COUNT(education_form_id) THEN MAX(education_form_id)
    ELSE NULL
  END AS computed_education_form_id,
  CASE
    WHEN COUNT(DISTINCT education_form_id) = 1
     AND COUNT(*) = COUNT(education_form_id) THEN MAX(education_form_name)
    ELSE NULL
  END AS computed_education_form_name,
  COUNT(*) AS distinct_plan_count
FROM UniquePlans;
```

Быстрая проверка текущего кэша одного состава:

```sql
USE [msu_sched];
GO

DECLARE @audience_id INT = 146;

SELECT
  audience.id,
  audience.[Name],
  audience.education_level_id,
  level_ref.[name] AS education_level_name,
  audience.education_form_id,
  form_ref.[name] AS education_form_name
FROM dbo.Audience AS audience
LEFT JOIN dbo.Educ_Level AS level_ref ON level_ref.id = audience.education_level_id
LEFT JOIN dbo.Educ_Form AS form_ref ON form_ref.id = audience.education_form_id
WHERE audience.id = @audience_id;
```

Этот запрос проверяет собственные значения кэша. При выводе реестра для подгруппы без собственных связей применяется также [контекст родительской группы](../architecture/audience-education-context.md):

```sql
USE [msu_sched];
GO

DECLARE @faculty_id INT = 5;
DECLARE @education_level_id INT = 1;
DECLARE @education_form_id INT = 1;

SELECT audience.id, audience.[Name], audience.education_level_id, audience.education_form_id
FROM dbo.Audience AS audience
WHERE audience.faculty_id = @faculty_id
  AND audience.education_level_id = @education_level_id
  AND audience.education_form_id = @education_form_id
ORDER BY audience.[Name], audience.id;
```

## Схема участвующих таблиц

```text
Educ_Level  1 ── * Audience * ── 1 Educ_Form
                  │
        ┌─────────┼─────────┬─────────────┬─────────────┐
        │         │         │             │             │
        *         *         *             *             *
 AudiencePlan AudienceSubplan AudienceGroup AudienceMember AudiencePart
        │         │         │             │             │
   Educ_Plan  Sub_Plan  Group_Stud    Student      Audience
```

`Audience.education_level_id` и `Audience.education_form_id` остаются физическими колонками, но их смысл изменён: это кэш вычисленного контекста, а не самостоятельный выбор пользователя.

## Технический поток

1. `/groups` получает выбранный факультет из общего контекста, вызывает `listTimetablesByFaculty`, выбирает единственную строку с `is_working = 1` через тот же механизм, что используется в отчётах, и загружает её параметры, активные планы и справочники уровней/форм для фильтров реестра. Сохранённый ID последнего открытого расписания игнорируется; собственный выбор расписания на странице не хранится. Если рабочего расписания нет, реестр не смешивает данные разных расписаний, а создание состава блокируется с пояснением.
2. `/schedule/audiences` оставлен только как совместимый редирект на основной реестр `/groups`. Рабочие компоненты и Server Actions в `app/schedule/audiences` продолжают использоваться редактором состава, справочником выбора состава и редактором серий.
3. `AudienceManager` не показывает ручные поля уровня и формы. Вместо них он показывает readonly-блок вычисленного учебного контекста; для плановой учебной группы отдельно доступны выбор учебного плана и множественный выбор дополнительных подпланов.
4. `saveAudienceAction` передаёт данные в `saveAudience`; значения уровня/формы из браузера не используются как источник истины.
5. `saveAudience` допускает учебную группу без исходной группы NewStud, если задан `educPlanId`, и сохраняет `Audience`, участников, группы, дочерние составы, планы и подпланы. Для выбранного плана основной подплан добавляется автоматически, а выбранные дополнительные подпланы сохраняются отдельными строками `AudienceSubplan`.
6. `syncAudienceAndParentEducationContexts` пересчитывает кэш для сохранённого состава и всех родительских составов, которые включают его через `AudiencePart`.
7. `deriveAudienceEducationContext` разворачивает дерево состава и возвращает подробности: планы, подпланы, найденные формы/уровни, статусы `single`, `mixed`, `unknown` и предупреждения.
8. Если статус `mixed` или `unknown`, соответствующая колонка кэша записывается как `NULL`.
