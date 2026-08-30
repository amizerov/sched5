# Печатная форма расписания

Страница **«Отчёты»** формирует недельную печатную форму фактического расписания для выбранного учебного контекста. Например: **«Специалитет, 1-й курс»**.

## Как сформировать отчёт

1. Сначала откройте нужное рабочее расписание — оно становится контекстом отчёта.
2. Откройте пункт **«Отчёты»** в левом меню. Факультет и расписание показаны без возможности изменения.
3. Укажите уровень образования, форму обучения и курс.
4. Выберите один учебный план. Список содержит только планы, у которых есть фактические занятия в текущем расписании и выбранном учебном контексте.
5. Выберите одну или несколько групп этого плана. По умолчанию выбраны все найденные группы.
6. Нажмите **«Сформировать»**.
7. Проверьте матрицу: слева дни недели и фактическое время, по горизонтали группы. Нажмите **«Печать»**. Браузер откроет стандартный диалог печати; лист подготовлен в формате A4, альбомная ориентация.

В карточке занятия показаны дисциплина, тип занятия, составы слушателей, преподаватели, аудитория и период фактических занятий. Общая лекция, относящаяся к нескольким соседним группам, объединяет их ячейки. Групповые практикумы остаются в своих колонках. Если одинаковое занятие повторяется в семестре, его экземпляры объединяются в одну карточку с диапазоном дат и количеством занятий.

## Ограничения

- Отчёт использует фактические строки `Schedule`, а не шаблон `SeriesSlot`. Ручные переносы поэтому не теряются.
- Отменённые занятия (`Schedule.is_cancelled = 1`) не печатаются.
- Уровень, форма, курс и план среза определяются по effective local groups: запрос рекурсивно раскрывает `AudiencePart` и проверяет контекст каждой дочерней группы.
- Одна печатная форма по-прежнему строится для выбранного `Educ_Plan`, но общая Series с mixed-stream попадает во все соответствующие срезы своих фактических групп.
- Если у состава не заполнен учебный контекст, его занятия не попадут в выборку по уровню и курсу до исправления состава.
- Колонки определяются по `AudienceGroup` effective-дочерних групп. Сам поток не обязан иметь прямые `AudienceGroup`.

## Технический поток

```text
/reports
  → listTimetablesByFaculty(NFirm)
  → sql/fetch_printable_report_forms.sql
  → sql/fetch_printable_report_plans.sql
  → loadPrintableCourseSchedule(...)
  → sql/fetch_printable_report_groups.sql
  → sql/fetch_printable_course_schedule.sql
  → Schedule + Series + x_Schedule_Audience + AudiencePart + AudienceGroup
  → группировка фактических экземпляров по day/start/end/resources
  → HTML-таблица Пн–Сб
  → window.print()
```

Идентичность фактического занятия сохраняется через `Schedule.id`. Объединение для печати выполняется только для строк одной серии с одинаковыми фактическими днём, временем, аудиторией, составами, преподавателями и типом занятия.

## Проверка данных в SSMS

Приложение выполняет запрос из `sql/fetch_printable_course_schedule.sql`. Для ручной проверки задайте реальные значения:

```sql
DECLARE @faculty_nfirm INT = 270;
DECLARE @timetable_id INT = 1;
DECLARE @education_level_id INT = 1; -- специалитет
DECLARE @education_form_id INT = 1;  -- очная
DECLARE @course_no INT = 1;
DECLARE @educ_plan_id INT = 1;

;WITH AudienceTree AS
(
    SELECT
        sc.id AS schedule_id,
        xsa.audience_id AS root_audience_id,
        xsa.audience_id,
        CAST(N',' + CONVERT(nvarchar(20), xsa.audience_id) + N',' AS nvarchar(max)) AS visited_path
    FROM msu_sched.dbo.Schedule AS sc
    INNER JOIN msu_sched.dbo.Series AS s ON s.id = sc.series_id
    INNER JOIN msu_sched.dbo.x_Schedule_Audience AS xsa ON xsa.schedule_id = sc.id
    WHERE s.timetable_id = @timetable_id
      AND ISNULL(sc.is_cancelled, 0) = 0

    UNION ALL

    SELECT
        tree.schedule_id,
        tree.root_audience_id,
        part.child_audience_id,
        CAST(tree.visited_path + CONVERT(nvarchar(20), part.child_audience_id) + N',' AS nvarchar(max))
    FROM AudienceTree AS tree
    INNER JOIN msu_sched.dbo.AudiencePart AS part
        ON part.parent_audience_id = tree.audience_id
    WHERE CHARINDEX(N',' + CONVERT(nvarchar(20), part.child_audience_id) + N',', tree.visited_path) = 0
)
SELECT DISTINCT
    tree.schedule_id,
    root.[Name] AS audience_name,
    local_group.[Name] AS effective_group_name,
    source_group.group_id
FROM AudienceTree AS tree
INNER JOIN msu_sched.dbo.Audience AS root ON root.id = tree.root_audience_id
INNER JOIN msu_sched.dbo.Audience AS local_group ON local_group.id = tree.audience_id
INNER JOIN msu_sched.dbo.AudienceGroup AS source_group ON source_group.audience_id = tree.audience_id
INNER JOIN msu_sched.dbo.AudiencePlan AS plan_link
    ON plan_link.audience_id = tree.audience_id
   AND plan_link.nfirm = @faculty_nfirm
   AND plan_link.plan_id = @educ_plan_id
WHERE local_group.education_level_id = @education_level_id
  AND local_group.education_form_id = @education_form_id
  AND local_group.course_no = @course_no
ORDER BY tree.schedule_id, effective_group_name
OPTION (MAXRECURSION 50);
```

## Участвующие таблицы

| Таблица | Назначение |
|---|---|
| `Timetable` | выбранное расписание факультета и его учебный период |
| `Series` | дисциплина и принадлежность фактического занятия расписанию |
| `Schedule` | фактические дата, начало, окончание, аудитория и преподаватель |
| `x_Schedule_Audience` | составы слушателей конкретного занятия |
| `Audience` | название локальной группы или потока и вычисленный учебный контекст |
| `AudiencePart` | композиция потока из локальных учебных групп |
| `AudienceGroup` | происхождение локальной группы из NewStud |
| `AudiencePlan` | обязательная принадлежность состава выбранному учебному плану |
| `NewStud.dbo.Group_Stud` | канонические названия групп для горизонтальной шкалы отчёта |
| `NewStud.dbo.Educ_Plan` | название выбранного учебного плана |
| `x_Schedule_Prepod`, `Prepod` | полный список преподавателей занятия |
| `ClassType` | тип занятия |
| `Room` | резервное название аудитории |

Изменений схемы БД для печатной формы не требуется.

Колонки отчёта — это исходные академические группы. Связь `AudienceGroup.group_id`
разрешается через канонический справочник `NewStud.dbo.Group_Stud`, поэтому в шапке
показываются названия вроде `101`, `102`, а не названия сохранённых составов слушателей.
